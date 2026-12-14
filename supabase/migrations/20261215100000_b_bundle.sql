-- B 묶음 (12/14 세 역할 검토, decisions D31·D32·D33)
-- 만드는 것:
--   1) 어르신 기기 열쇠 찾기를 한 곳에 (elder_device_for) — 기기용 DB 함수 7개가 같이 쓴다
--   2) '답할 수 있는 날수 14일'을 한 곳에 (elder_answer_days) — lib/schedule.ts ELDER_ANSWER_DAYS와 같아야 한다
--   3) elder_help: 새로 만든 요청이면 'ok', 이미 열린 요청이 있으면 'already' (발신인 알림을 한 번만 보내려고)
--   4) 발신인 휴대폰 알림 주소 (sender_push_subscriptions) — '도와주세요'가 오면 발신인 휴대폰으로 알림
--   5) replies.elder_initiated — 발신인 대신 기록에 '어르신이 먼저 연락하심' (지표 3, D32)
-- 하는 일은 그대로다. 함수 안의 같은 줄을 한 곳으로 모은 것뿐이다 (3번만 돌려주는 값이 하나 늘었다).

-- 1) 기기 열쇠 → 연결된 기기·어르신·발신인. 끊긴 기기·이상한 값이면 아무것도 돌려주지 않는다.
--    화면에서 직접 부르지 못하게 하고, 아래 기기용 함수들만 쓴다.
create function public.elder_device_for(p_token_hash text)
returns table (device_id uuid, elder_id uuid, operator_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.elder_id, d.operator_id
  from public.elder_devices d
  where p_token_hash ~ '^[0-9a-f]{64}$'
    and d.token_hash = p_token_hash
    and d.revoked_at is null;
$$;

revoke execute on function public.elder_device_for(text) from public, anon, authenticated;

-- 2) 어르신이 답할 수 있는 날수 (보낸 날부터)
create function public.elder_answer_days()
returns integer
language sql
immutable
set search_path = ''
as $$ select 14 $$;

revoke execute on function public.elder_answer_days() from public, anon, authenticated;

-- 기기용 함수들을 다시 만든다 (모양은 그대로)

create or replace function public.elder_me(p_token_hash text)
returns table (call_name text, status text, sender_label text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device_id uuid;
  v_month date := date_trunc('month', (now() at time zone 'Asia/Seoul'))::date;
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

create or replace function public.elder_save_push(
  p_token_hash text,
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device record;
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return 'not_connected';
  end if;

  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000
     or p_p256dh is null or length(p_p256dh) not between 20 and 200
     or p_auth is null or length(p_auth) not between 8 and 100 then
    return 'bad';
  end if;

  insert into public.push_subscriptions (operator_id, elder_id, device_id, endpoint, p256dh, auth)
  values (v_device.operator_id, v_device.elder_id, v_device.device_id, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set operator_id = excluded.operator_id,
        elder_id = excluded.elder_id,
        device_id = excluded.device_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        failed_at = null;

  update public.elder_devices set last_seen_at = now() where id = v_device.device_id;
  return 'ok';
end;
$$;

create or replace function public.elder_today(p_token_hash text)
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
  v_device record;
  v_state text;
  v_last_asked timestamptz;
  v_last_reply timestamptz;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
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

  select max(coalesce(m.sent_at, m.created_at)) into v_last_asked
  from public.message_occurrences mo
  join public.messages m on m.id = mo.message_id
  where mo.occurrence_id = p_occurrence_id
    and m.elder_id = v_device.elder_id
    and m.guardian_id is null
    and m.kind in ('ask_d1', 'ask_d3')
    and m.status = 'sent'
    and m.send_date between v_today - public.elder_answer_days() and v_today;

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
  set state = case when p_kind = 'paid' then 'paid' else 'unpaid' end,
      closed_at = case when p_kind = 'paid' then now() else null end
  where id = p_occurrence_id;

  update public.elder_devices set last_seen_at = now() where id = v_device.device_id;
  return 'ok';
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
  v_month date := date_trunc('month', (now() at time zone 'Asia/Seoul'))::date;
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

-- 3) 'ok' 새 요청 / 'already' 이미 열린 요청 있음 / 'not_connected'
create or replace function public.elder_help(p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device record;
  v_result text := 'already';
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return 'not_connected';
  end if;

  -- 같은 어르신이 동시에 두 번 눌러도 요청은 하나 (어르신 줄을 잠근다)
  perform 1 from public.elders e where e.id = v_device.elder_id for update;

  if not exists (
    select 1 from public.help_requests h
    where h.elder_id = v_device.elder_id
      and h.handled_at is null
      and h.requested_at > now() - interval '3 hours'
  ) then
    insert into public.help_requests (operator_id, elder_id)
    values (v_device.operator_id, v_device.elder_id);
    v_result := 'ok';
  end if;

  update public.elder_devices set last_seen_at = now() where id = v_device.device_id;
  return v_result;
end;
$$;

create or replace function public.elder_notices(p_token_hash text)
returns table (guardian_name text, kind text, send_date date)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_elder_id uuid;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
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

-- 4) 발신인 휴대폰 알림 주소. 발신인이 '오늘' 화면에서 켠다. 보내기는 서버(서버 전용 열쇠)가 한다.
create table public.sender_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 20 and 200),
  auth text not null check (length(auth) between 8 and 100),
  created_at timestamptz not null default now(),
  failed_at timestamptz,                                    -- 더는 닿지 않음
  unique (operator_id, endpoint)
);

alter table public.sender_push_subscriptions enable row level security;

create policy "발신인은 자기 알림 주소만 본다"
  on public.sender_push_subscriptions for select to authenticated
  using (operator_id = (select auth.uid()));

create policy "발신인은 자기 알림 주소만 넣는다"
  on public.sender_push_subscriptions for insert to authenticated
  with check (operator_id = (select auth.uid()));

create policy "발신인은 자기 알림 주소만 고친다"
  on public.sender_push_subscriptions for update to authenticated
  using (operator_id = (select auth.uid()))
  with check (operator_id = (select auth.uid()));

create policy "발신인은 자기 알림 주소만 지운다"
  on public.sender_push_subscriptions for delete to authenticated
  using (operator_id = (select auth.uid()));

revoke all on public.sender_push_subscriptions from anon;

-- 5) '어르신이 먼저 연락하심' (발신인 손 기록에만)
alter table public.replies
  add column elder_initiated boolean not null default false,
  add constraint replies_initiated_only_from_sender check (not elder_initiated or source = 'sender');

drop function public.sender_record(uuid, text, text, text);

create function public.sender_record(
  p_occurrence_id uuid,
  p_kind text,
  p_reason text,
  p_note text,
  p_elder_initiated boolean default false
)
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
  set state = case when p_kind = 'paid' then 'paid' else 'unpaid' end,
      closed_at = case when p_kind = 'paid' then now() else null end
  where id = p_occurrence_id;

  return 'ok';
end;
$$;

revoke execute on function public.sender_record(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.sender_record(uuid, text, text, text, boolean) to authenticated;
