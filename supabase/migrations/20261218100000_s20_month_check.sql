-- S20 매달 마지막 날 물음 (12/18, decisions D11·D30, UX 검토 12/16)
-- 달력 마지막 날 연락 시간에 어르신마다 한 번 "우편함과 문자를 봐 주세요. '아직 안 냈다'는 종이나 문자가 와 있나요?"
-- 답: none(안 왔어요) / came(왔어요) / unknown(모르겠어요). 다음 달 3일까지 답하실 수 있다 [가정: 3일].
-- '왔어요'·'모르겠어요'면 발신인 '지금 할 일'에 뜨고, 발신인이 전화로 여쭌 뒤 어느 항목인지 고른다 (D11).
-- 고른 회차는 '미납 확인'(unpaid)이 되고, 어르신이 '나갔어요'라 하셨던 회차면 ★★(missed), 아니면 ★(found).
-- 답이 없으면 기록만 남는다 (답 없음은 미납이 아님).

-- 1) 마지막 날 물음
create table public.month_checks (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  ask_date date not null,                                     -- 그달 마지막 날
  status text not null default 'scheduled'
    check (status in ('scheduled', 'sent', 'failed')),        -- 보내는 중 / 알림 닿음 / 안 닿음
  fail_reason text,
  sent_at timestamptz,
  answer text check (answer in ('none', 'came', 'unknown')),
  answered_at timestamptz,
  occurrence_id uuid references public.occurrences (id) on delete set null,  -- 발신인이 고른 회차
  handled_at timestamptz,                                     -- 발신인이 끝냄 (항목 고름, 또는 '아니었어요')
  created_at timestamptz not null default now(),
  unique (elder_id, ask_date)
);

create index month_checks_operator_open_idx on public.month_checks (operator_id)
  where handled_at is null;

alter table public.month_checks enable row level security;

create policy "발신인은 자기 어르신의 마지막 날 물음만 본다"
  on public.month_checks for select to authenticated
  using (operator_id = (select auth.uid()));

-- 만들기·보낸 기록은 정해진 시간에 서버가(관리자 열쇠), 답은 어르신 기기 DB 함수로,
-- 항목 고르기는 발신인 DB 함수로만
revoke insert, update, delete on public.month_checks from anon, authenticated;

-- 2) 회차의 마지막 날 표시: missed = ★★ (나갔다고 하셨는데 고지서가 옴), found = ★
alter table public.occurrences
  add column month_mark text check (month_mark in ('missed', 'found'));

-- 3) 어르신 화면: 지금 답하실 마지막 날 물음 (알림이 닿은 것, 마지막 날부터 3일 안)
create function public.elder_month_check(p_token_hash text)
returns table (check_id uuid, ask_date date, answer text, item_names text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_elder_id uuid;
  v_today date := public.kst_today();
begin
  select f.elder_id into v_elder_id from public.elder_device_for(p_token_hash) f;
  if v_elder_id is null then
    return;
  end if;

  return query
    select c.id, c.ask_date, c.answer,
      (select string_agg(x.name, '·' order by x.first_due)
       from (select i.name, min(i.due_day) as first_due
             from public.items i
             where i.elder_id = v_elder_id and i.active
             group by i.name) x)
    from public.month_checks c
    where c.elder_id = v_elder_id
      and c.status = 'sent'
      and v_today between c.ask_date and c.ask_date + 3
    order by c.ask_date desc
    limit 1;
end;
$$;

-- 4) 어르신이 답하신다. 'ok' / 'not_connected' / 'bad' / 'not_found' / 'already'
create function public.elder_month_answer(p_token_hash text, p_check_id uuid, p_answer text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device record;
  v_check record;
  v_today date := public.kst_today();
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return 'not_connected';
  end if;
  if p_answer is null or p_answer not in ('none', 'came', 'unknown') then
    return 'bad';
  end if;

  select * into v_check from public.month_checks c
  where c.id = p_check_id and c.elder_id = v_device.elder_id
  for update;
  if v_check.id is null or v_check.status <> 'sent'
     or v_today not between v_check.ask_date and v_check.ask_date + 3 then
    return 'not_found';
  end if;
  if v_check.answer is not null then
    return 'already';
  end if;

  update public.month_checks set answer = p_answer, answered_at = now() where id = p_check_id;
  update public.elder_devices set last_seen_at = now() where id = v_device.device_id;
  return 'ok';
end;
$$;

-- 5) 어르신 '잘못 눌렀어요'. 발신인이 이미 항목을 골랐거나 끝냈으면 'not_allowed'
create function public.elder_month_undo(p_token_hash text, p_check_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device record;
  v_check record;
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return 'not_connected';
  end if;

  select * into v_check from public.month_checks c
  where c.id = p_check_id and c.elder_id = v_device.elder_id
  for update;
  if v_check.id is null or v_check.answer is null then
    return 'not_found';
  end if;
  if v_check.handled_at is not null then
    return 'not_allowed';
  end if;

  update public.month_checks set answer = null, answered_at = null where id = p_check_id;
  return 'ok';
end;
$$;

-- 6) 발신인이 전화로 여쭌 뒤 어느 항목인지 고른다 (p_occurrence_id), 또는 아니었다고 끝낸다 (null).
--    고른 회차: 그 어르신의 회차, 나가는 날이 마지막 날 앞 40일 안 [가정]. 'ok' / 'not_found' / 'bad'
create function public.sender_month_pick(p_check_id uuid, p_occurrence_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_check record;
  v_occ record;
  v_last_elder text;
begin
  select * into v_check from public.month_checks c
  where c.id = p_check_id and c.operator_id = (select auth.uid())
  for update;
  if v_check.id is null then
    return 'not_found';
  end if;
  if v_check.handled_at is not null then
    return 'ok';  -- 이미 끝남 (두 번 누름)
  end if;

  if p_occurrence_id is not null then
    select o.* into v_occ from public.occurrences o
    where o.id = p_occurrence_id and o.elder_id = v_check.elder_id
      and o.d0 between v_check.ask_date - 40 and v_check.ask_date
    for update;
    if v_occ.id is null then
      return 'bad';
    end if;

    -- 어르신이 마지막으로 하신 말씀이 '나갔어요'였으면 ★★
    select r.kind into v_last_elder from public.replies r
    where r.occurrence_id = p_occurrence_id and r.source = 'elder'
    order by r.recorded_at desc limit 1;

    update public.occurrences
    set state = 'unpaid',
        closed_at = null,
        month_mark = case when v_last_elder = 'paid' then 'missed' else 'found' end
    where id = p_occurrence_id;
  end if;

  update public.month_checks
  set occurrence_id = p_occurrence_id, handled_at = now()
  where id = p_check_id;
  return 'ok';
end;
$$;

revoke execute on function public.elder_month_check(text) from public;
revoke execute on function public.elder_month_answer(text, uuid, text) from public;
revoke execute on function public.elder_month_undo(text, uuid) from public;
revoke execute on function public.sender_month_pick(uuid, uuid) from public, anon;
grant execute on function public.elder_month_check(text) to anon, authenticated;
grant execute on function public.elder_month_answer(text, uuid, text) to anon, authenticated;
grant execute on function public.elder_month_undo(text, uuid) to anon, authenticated;
grant execute on function public.sender_month_pick(uuid, uuid) to authenticated;
