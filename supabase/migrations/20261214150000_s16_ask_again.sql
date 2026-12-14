-- S16. 답이 없으면 3일째 같은 틀로 다시 알림이 간다 (decisions D10)
-- 만드는 것:
--   1) 어르신께 묻는 문자는 하루 한 통: 처음 묻기(ask_d1)와 다시 묻기(ask_d3)를 합쳐서 (같은 날이면 한 통에 묶는다)
--   2) 어르신 화면 DB 함수 elder_today·elder_answer가 다시 묻기 문자도 본다 (나머지는 S12와 같다)

create unique index messages_one_elder_ask_per_day_idx
  on public.messages (elder_id, send_date)
  where guardian_id is null and kind in ('ask_d1', 'ask_d3');

create or replace function public.elder_today(p_token_hash text)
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
      and m.kind in ('ask_d1', 'ask_d3')
      and m.status = 'sent'
      and m.send_date between v_today - 14 and v_today
    order by o.id, m.send_date desc;
end;
$$;

create or replace function public.elder_answer(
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
        and m.kind in ('ask_d1', 'ask_d3')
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

