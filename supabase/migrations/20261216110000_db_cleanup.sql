-- DB 정리: 같은 규칙을 여러 함수가 따로 적던 것을 작은 도우미 하나씩으로 모음.
-- 하는 일은 그대로다(돌려주는 값·권한 같음). create or replace는 기존 권한(grant)을 그대로 둔다.
--
-- 1) 한국 오늘 날짜·이번 달 첫날  → kst_today(), kst_month_start()
-- 2) "어르신께 이 회차를 마지막으로 여쭌 때(답할 수 있는 14일 안)" → elder_last_asked()
-- 3) 답 종류 → 회차 상태(paid 아니면 unpaid) → state_for_reply()

-- ── 도우미 ───────────────────────────────────────────────

create or replace function public.kst_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Seoul')::date $$;

create or replace function public.kst_month_start()
returns date
language sql
stable
set search_path = ''
as $$ select date_trunc('month', (now() at time zone 'Asia/Seoul'))::date $$;

create or replace function public.elder_last_asked(p_elder_id uuid, p_occurrence_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(coalesce(m.sent_at, m.created_at))
  from public.message_occurrences mo
  join public.messages m on m.id = mo.message_id
  where mo.occurrence_id = p_occurrence_id
    and m.elder_id = p_elder_id
    and m.guardian_id is null
    and m.kind in ('ask_d1', 'ask_d3')
    and m.status = 'sent'
    and m.send_date between public.kst_today() - public.elder_answer_days() and public.kst_today();
$$;

create or replace function public.state_for_reply(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$ select case when p_kind = 'paid' then 'paid' else 'unpaid' end $$;

-- 도우미는 다른 함수 안에서만 쓴다. 밖(앱·브라우저)에서는 부르지 못하게.
revoke execute on function public.kst_today() from public, anon, authenticated;
revoke execute on function public.kst_month_start() from public, anon, authenticated;
revoke execute on function public.elder_last_asked(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.state_for_reply(text) from public, anon, authenticated;

-- ── 어르신 답 ────────────────────────────────────────────

create or replace function public.elder_answer(p_token_hash text, p_occurrence_id uuid, p_kind text, p_reason text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device record;
  v_state text;
  v_last_asked timestamptz;
  v_last_reply timestamptz;
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return 'not_connected';
  end if;
  if p_kind is null or p_kind not in ('paid', 'unpaid', 'unknown') then
    return 'bad';
  end if;
  if p_reason is not null
     and (p_kind = 'paid' or p_reason not in ('balance', 'card_changed', 'busy', 'forgot', 'other')) then
    return 'bad';
  end if;

  select o.state into v_state
  from public.occurrences o
  where o.id = p_occurrence_id and o.elder_id = v_device.elder_id
  for update of o;

  v_last_asked := public.elder_last_asked(v_device.elder_id, p_occurrence_id);

  if v_state is null or v_last_asked is null then
    return 'not_found';
  end if;

  select max(r.recorded_at) into v_last_reply
  from public.replies r where r.occurrence_id = p_occurrence_id;

  if not (v_state = 'pending'
          or (v_state = 'unpaid' and v_last_asked > coalesce(v_last_reply, '-infinity'::timestamptz))) then
    return 'already';
  end if;

  insert into public.replies (operator_id, elder_id, occurrence_id, kind, reason, source)
  values (v_device.operator_id, v_device.elder_id, p_occurrence_id, p_kind, p_reason, 'elder');

  update public.occurrences
  set state = public.state_for_reply(p_kind),
      closed_at = case when p_kind = 'paid' then now() else null end
  where id = p_occurrence_id;

  update public.elder_devices set last_seen_at = now() where id = v_device.device_id;
  return 'ok';
end;
$$;

-- ── 어르신 되돌리기 ──────────────────────────────────────

create or replace function public.elder_undo(p_token_hash text, p_occurrence_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device record;
  v_state text;
  v_reply record;
  v_prev record;
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return 'not_connected';
  end if;

  select o.state into v_state
  from public.occurrences o
  where o.id = p_occurrence_id and o.elder_id = v_device.elder_id
  for update of o;
  if v_state is null then
    return 'not_found';
  end if;

  if public.elder_last_asked(v_device.elder_id, p_occurrence_id) is null then
    return 'not_allowed';
  end if;

  select r.* into v_reply
  from public.replies r
  where r.occurrence_id = p_occurrence_id
  order by r.recorded_at desc, r.id desc
  limit 1;
  if v_reply.id is null or v_reply.source <> 'elder' then
    return 'not_allowed';
  end if;

  if exists (
    select 1
    from public.message_occurrences mo
    join public.messages m on m.id = mo.message_id
    where mo.occurrence_id = p_occurrence_id
      and m.guardian_id is not null
      and m.status = 'sent'
      and coalesce(m.sent_at, m.created_at) > v_reply.recorded_at
  ) then
    return 'not_allowed';
  end if;

  insert into public.reply_undos (operator_id, elder_id, occurrence_id, kind, reason, recorded_at)
  values (v_reply.operator_id, v_reply.elder_id, v_reply.occurrence_id, v_reply.kind, v_reply.reason, v_reply.recorded_at);
  delete from public.replies where id = v_reply.id;

  select r.kind, r.recorded_at into v_prev
  from public.replies r
  where r.occurrence_id = p_occurrence_id
  order by r.recorded_at desc, r.id desc
  limit 1;

  update public.occurrences
  set state = case when v_prev.kind is null then 'pending' else public.state_for_reply(v_prev.kind) end,
      closed_at = case when v_prev.kind = 'paid' then v_prev.recorded_at else null end
  where id = p_occurrence_id;

  update public.elder_devices set last_seen_at = now() where id = v_device.device_id;
  return 'ok';
end;
$$;

-- ── 발신인 기록 ──────────────────────────────────────────

create or replace function public.sender_record(p_occurrence_id uuid, p_kind text, p_reason text, p_note text, p_elder_initiated boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_elder_id uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null then
    return 'not_logged_in';
  end if;
  if p_kind is null or p_kind not in ('paid', 'unpaid', 'unknown') then
    return 'bad';
  end if;
  if p_reason is not null
     and (p_kind = 'paid' or p_reason not in ('balance', 'card_changed', 'busy', 'forgot', 'other')) then
    return 'bad';
  end if;
  if v_note is not null and char_length(v_note) > 100 then
    return 'bad';
  end if;

  select o.elder_id into v_elder_id
  from public.occurrences o
  where o.id = p_occurrence_id and o.operator_id = v_uid
  for update of o;

  if v_elder_id is null then
    return 'not_found';
  end if;

  insert into public.replies
    (operator_id, elder_id, occurrence_id, kind, reason, source, note, elder_initiated)
  values
    (v_uid, v_elder_id, p_occurrence_id, p_kind, p_reason, 'sender', v_note, coalesce(p_elder_initiated, false));

  update public.occurrences
  set state = public.state_for_reply(p_kind),
      closed_at = case when p_kind = 'paid' then now() else null end
  where id = p_occurrence_id;

  return 'ok';
end;
$$;

-- ── 한국 날짜만 도우미로 바꾼 함수들(나머지는 그대로) ────

create or replace function public.elder_today(p_token_hash text)
returns table(occurrence_id uuid, item_name text, institution text, item_kind text, d0 date, greeting text, state text, answerable boolean)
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
      and m.send_date between v_today - public.elder_answer_days() and v_today
    order by o.id, m.send_date desc, coalesce(m.sent_at, m.created_at) desc;
end;
$$;

create or replace function public.elder_notices(p_token_hash text)
returns table(guardian_name text, kind text, send_date date)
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
    select distinct g.call_name, m.kind, m.send_date
    from public.messages m
    join public.guardians g on g.id = m.guardian_id
    where m.elder_id = v_elder_id
      and m.status = 'sent'
      and m.send_date between v_today - 7 and v_today
    order by m.send_date desc;
end;
$$;

create or replace function public.elder_me(p_token_hash text)
returns table(call_name text, status text, sender_label text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device_id uuid;
  v_month date := public.kst_month_start();
begin
  select f.device_id into v_device_id from public.elder_device_for(p_token_hash) f;
  if v_device_id is null then
    return;
  end if;

  update public.elder_devices set last_seen_at = now() where id = v_device_id;

  return query
    select
      e.call_name,
      case
        when e.status = 'paused_month' and (e.paused_month is null or e.paused_month < v_month)
          then 'active'
        else e.status
      end,
      e.sender_label
    from public.elder_devices d
    join public.elders e on e.id = d.elder_id
    where d.id = v_device_id;
end;
$$;

create or replace function public.elder_stop(p_token_hash text, p_mode text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device record;
  v_status text;
  v_month date := public.kst_month_start();
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return 'not_connected';
  end if;
  if p_mode is null or p_mode not in ('month', 'all') then
    return 'bad';
  end if;

  select e.status into v_status from public.elders e where e.id = v_device.elder_id for update;

  if p_mode = 'all' then
    update public.elders
    set status = 'stopped', stopped_at = now(), paused_month = null
    where id = v_device.elder_id;
  elsif v_status <> 'stopped' then
    update public.elders
    set status = 'paused_month', paused_month = v_month
    where id = v_device.elder_id;
  end if;

  update public.elder_devices set last_seen_at = now() where id = v_device.device_id;
  return 'ok';
end;
$$;

create or replace function public.elder_month(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_device record;
  v_month date := public.kst_month_start();
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return null;
  end if;

  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'name', i.name, 'kind', i.kind,
        'repeat', i.repeat, 'due_day', i.due_day, 'due_month', i.due_month
      ) order by i.due_day, i.name)
      from public.items i
      where i.elder_id = v_device.elder_id and i.active
    ), '[]'::jsonb),
    'holidays', coalesce((
      select jsonb_agg(h.date order by h.date)
      from public.holidays h
      where (h.operator_id is null or h.operator_id = v_device.operator_id)
        and h.date between v_month - 31 and v_month + 400
    ), '[]'::jsonb),
    'occurrences', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_id', o.item_id, 'name', i.name, 'due_date', o.due_date, 'd0', o.d0, 'state', o.state,
        'reply_kind', lr.kind, 'reply_source', lr.source
      ) order by o.d0, i.name)
      from public.occurrences o
      join public.items i on i.id = o.item_id
      left join lateral (
        select r.kind, r.source from public.replies r
        where r.occurrence_id = o.id
        order by r.recorded_at desc, r.id desc
        limit 1
      ) lr on true
      where o.elder_id = v_device.elder_id
        and i.active
        and (o.due_date >= v_month or o.state in ('pending', 'unpaid', 'no_answer'))
    ), '[]'::jsonb)
  );
end;
$$;
