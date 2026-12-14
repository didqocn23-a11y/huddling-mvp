-- S16 더하기 (12/14 사용자 결정: PRD 3장 시점표대로 '아직 안 냈어요'·'모르겠어요'로 답한 회차도 D+3에 다시 여쭌다)
-- 다시 여쭌 물음에는 어르신이 다시 답하실 수 있어야 한다 (예: "이제 냈어요" → 나갔어요).
-- '답할 수 있음' = 아직 답이 없음, 또는 '미납 확인'인데 마지막 답보다 뒤에 보낸 물음이 있음.
-- 화면에 '답할 수 있음'을 알려 주려고 elder_today에 칸 하나를 더한다 (돌려주는 모양이 바뀌어 지우고 다시 만든다).

drop function public.elder_today(text);

create function public.elder_today(p_token_hash text)
returns table (
  occurrence_id uuid,
  item_name text,
  institution text,
  item_kind text,
  d0 date,
  greeting text,
  state text,
  answerable boolean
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
      o.state,
      (o.state = 'pending'
        or (o.state = 'unpaid'
            and coalesce(m.sent_at, m.created_at) > coalesce(
              (select max(r.recorded_at) from public.replies r where r.occurrence_id = o.id),
              '-infinity'::timestamptz)))
    from public.messages m
    join public.message_occurrences mo on mo.message_id = m.id
    join public.occurrences o on o.id = mo.occurrence_id
    join public.items i on i.id = o.item_id
    where m.elder_id = v_elder_id
      and m.guardian_id is null
      and m.kind in ('ask_d1', 'ask_d3')
      and m.status = 'sent'
      and m.send_date between v_today - 14 and v_today
    order by o.id, m.send_date desc, coalesce(m.sent_at, m.created_at) desc;
end;
$$;

revoke execute on function public.elder_today(text) from public;
grant execute on function public.elder_today(text) to anon, authenticated;

-- 어르신 답: '답할 수 있음'일 때만 받는다 (나머지는 S12와 같다)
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
  v_last_asked timestamptz;
  v_last_reply timestamptz;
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

  -- 이 어르신께 보낸 물음(최근 14일)에 묶인 회차인가, 그 물음을 마지막으로 보낸 때
  select o.state into v_state
  from public.occurrences o
  where o.id = p_occurrence_id and o.elder_id = v_elder_id
  for update of o;

  select max(coalesce(m.sent_at, m.created_at)) into v_last_asked
  from public.message_occurrences mo
  join public.messages m on m.id = mo.message_id
  where mo.occurrence_id = p_occurrence_id
    and m.elder_id = v_elder_id
    and m.guardian_id is null
    and m.kind in ('ask_d1', 'ask_d3')
    and m.status = 'sent'
    and m.send_date between v_today - 14 and v_today;

  if v_state is null or v_last_asked is null then
    return 'not_found';
  end if;

  select max(r.recorded_at) into v_last_reply
  from public.replies r where r.occurrence_id = p_occurrence_id;

  if not (v_state = 'pending'
          or (v_state = 'unpaid' and v_last_asked > coalesce(v_last_reply, '-infinity'::timestamptz))) then
    return 'already'; -- 잘못 누르셨으면 발신인이 고친다 (12/14 사용자 결정, S13)
  end if;

  insert into public.replies (operator_id, elder_id, occurrence_id, kind, reason, source)
  values (v_operator_id, v_elder_id, p_occurrence_id, p_kind, p_reason, 'elder');

  update public.occurrences
  set state = case when p_kind = 'paid' then 'paid' else 'unpaid' end,
      closed_at = case when p_kind = 'paid' then now() else null end
  where id = p_occurrence_id;

  update public.elder_devices set last_seen_at = now() where token_hash = p_token_hash;
  return 'ok';
end;
$$;
