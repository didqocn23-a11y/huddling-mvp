-- S12. 어르신이 알림을 눌러 버튼으로 답하신다 (decisions D9·D21)
-- 만드는 것: replies(답 기록), occurrences.closed_at, 어르신 기기용 DB 함수 elder_today·elder_answer
-- 어르신 화면은 표를 직접 읽거나 쓰지 않는다. 기기 열쇠가 맞을 때만 이 함수들이 자기 회차를 보여 주고 답을 받는다 (D18).
-- 금액·계좌 칸은 없다 (D6).

-- 1) 답 기록
create table public.replies (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users (id) on delete cascade, -- 그 어르신을 등록한 발신인
  elder_id uuid not null references public.elders (id) on delete cascade,
  occurrence_id uuid not null references public.occurrences (id) on delete cascade,
  kind text not null
    check (kind in ('paid', 'unpaid', 'unknown', 'help', 'stop')),  -- 나갔어요 / 아직 안 냈어요 / 모르겠어요 / 도와주세요(S15) / 그만(S14)
  reason text
    check (reason is null or reason in ('balance', 'card_changed', 'busy', 'forgot', 'other')), -- 잔고 / 카드 바뀜 / 바빴음 / 잊음 / 그 밖
  source text not null check (source in ('elder', 'sender')),       -- 어르신 버튼 / 발신인 손 기록(S13)
  recorded_at timestamptz not null default now(),
  constraint replies_reason_only_when_not_paid check (reason is null or kind in ('unpaid', 'unknown'))
);

create index replies_occurrence_id_idx on public.replies (occurrence_id);
create index replies_elder_id_idx on public.replies (elder_id);

alter table public.replies enable row level security;

create policy "발신인은 자기 어르신의 답만 본다"
  on public.replies for select to authenticated
  using (operator_id = (select auth.uid()));

-- 답은 DB 함수로만 쓴다 (발신인 손 기록은 S13에서 연다)
revoke insert, update, delete on public.replies from anon, authenticated;

-- 2) 회차가 끝난 때 ('나갔어요'면 끝)
alter table public.occurrences add column closed_at timestamptz;

-- 3) 어르신 화면: 아직 답하지 않은 물음 (보낸 '다음 날 묻기'에 묶인 최근 14일 회차)
create function public.elder_today(p_token_hash text)
returns table (
  occurrence_id uuid,
  item_name text,
  institution text,
  item_kind text,
  d0 date,
  greeting text,
  state text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_elder_id uuid;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return;
  end if;

  select d.elder_id into v_elder_id
  from public.elder_devices d
  where d.token_hash = p_token_hash and d.revoked_at is null;

  if v_elder_id is null then
    return;
  end if;

  return query
    select distinct on (o.id)
      o.id,
      i.name,
      i.institution,
      i.kind,
      o.d0,
      split_part(m.body, E'\n', 1),
      o.state
    from public.messages m
    join public.message_occurrences mo on mo.message_id = m.id
    join public.occurrences o on o.id = mo.occurrence_id
    join public.items i on i.id = o.item_id
    where m.elder_id = v_elder_id
      and m.guardian_id is null
      and m.kind = 'ask_d1'
      and m.status = 'sent'
      and m.send_date between v_today - 14 and v_today
    order by o.id, m.send_date desc;
end;
$$;

revoke execute on function public.elder_today(text) from public;
grant execute on function public.elder_today(text) to anon, authenticated;

-- 4) 어르신이 답하신다. 'ok' / 'not_connected' / 'not_found' / 'already' / 'bad'
--    자기 기기의 어르신 회차이고, 보낸 물음에 묶였고, 아직 답이 없을 때만 받는다.
create function public.elder_answer(
  p_token_hash text,
  p_occurrence_id uuid,
  p_kind text,
  p_reason text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_elder_id uuid;
  v_operator_id uuid;
  v_state text;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'not_connected';
  end if;
  if p_kind is null or p_kind not in ('paid', 'unpaid', 'unknown') then
    return 'bad';
  end if;
  if p_reason is not null
     and (p_kind = 'paid' or p_reason not in ('balance', 'card_changed', 'busy', 'forgot', 'other')) then
    return 'bad';
  end if;

  select d.elder_id, e.operator_id into v_elder_id, v_operator_id
  from public.elder_devices d
  join public.elders e on e.id = d.elder_id
  where d.token_hash = p_token_hash and d.revoked_at is null;

  if v_elder_id is null then
    return 'not_connected';
  end if;

  -- 이 어르신께 보낸 물음에 묶인 회차인가 (남의 회차, 아직 안 물은 회차는 못 답한다)
  select o.state into v_state
  from public.occurrences o
  where o.id = p_occurrence_id
    and o.elder_id = v_elder_id
    and exists (
      select 1
      from public.message_occurrences mo
      join public.messages m on m.id = mo.message_id
      where mo.occurrence_id = o.id
        and m.elder_id = v_elder_id
        and m.guardian_id is null
        and m.kind = 'ask_d1'
        and m.status = 'sent'
        and m.send_date between v_today - 14 and v_today
    )
  for update of o;

  if v_state is null then
    return 'not_found';
  end if;
  if v_state <> 'pending' then
    return 'already'; -- 잘못 누르셨으면 발신인이 고친다 (12/14 사용자 결정, S13)
  end if;

  insert into public.replies (operator_id, elder_id, occurrence_id, kind, reason, source)
  values (v_operator_id, v_elder_id, p_occurrence_id, p_kind, p_reason, 'elder');

  update public.occurrences
  set state = case when p_kind = 'paid' then 'paid' else 'unpaid' end,
      closed_at = case when p_kind = 'paid' then now() else null end
  where id = p_occurrence_id;

  update public.elder_devices set last_seen_at = now() where token_hash = p_token_hash;

  -- 그 회차의 아직 안 나간 다시 묻기 취소는 다시 묻기(S16)를 만들 때 더한다
  return 'ok';
end;
$$;

revoke execute on function public.elder_answer(text, uuid, text, text) from public;
grant execute on function public.elder_answer(text, uuid, text, text) to anon, authenticated;
