-- S15. 어르신이 "도와주세요"를 누르시면 발신인이 바로 보고 지정인에게 알린다 (decisions D13·D22)
-- 만드는 것: help_requests(도움 요청), messages에 발신인 휴대폰 문자 칸,
--           어르신 기기용 DB 함수 elder_help(도움 요청)·elder_notices(지정인에게 연락드린 일 알림)
-- 도움 요청은 회차(항목)와 상관없어서 replies가 아니라 따로 둔다 (slices의 'replies.kind = 도와주세요'를 바꿈).
-- 앱은 지정인에게 문자를 자동으로 보내지 않는다. 발신인이 자기 휴대폰 문자 앱으로 보내고 '보냄'을 누른다 (D13·D22).

-- 1) 도움 요청
create table public.help_requests (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  requested_at timestamptz not null default now(),
  handled_at timestamptz                                     -- 발신인이 '확인함'을 누른 때
);

create index help_requests_elder_id_idx on public.help_requests (elder_id);
create index help_requests_open_idx on public.help_requests (operator_id) where handled_at is null;

alter table public.help_requests enable row level security;

create policy "발신인은 자기 어르신의 도움 요청만 본다"
  on public.help_requests for select to authenticated
  using (operator_id = (select auth.uid()));

create policy "발신인은 자기 어르신의 도움 요청만 확인함으로 바꾼다"
  on public.help_requests for update to authenticated
  using (operator_id = (select auth.uid()))
  with check (operator_id = (select auth.uid()));

-- 만들기는 어르신 기기 DB 함수로만, 발신인은 '확인함' 칸만 바꾼다
revoke insert, update, delete on public.help_requests from anon, authenticated;
grant update (handled_at) on public.help_requests to authenticated;

-- 2) 발신인 휴대폰으로 보낸 지정인 문자
alter table public.messages drop constraint messages_channel_check;
alter table public.messages
  add constraint messages_channel_check
    check (channel in ('push', 'manual', 'sender_phone')),  -- 앱 알림 / 손 기록 / 발신인 휴대폰 문자
  add column help_request_id uuid references public.help_requests (id) on delete set null;

create index messages_help_request_id_idx on public.messages (help_request_id)
  where help_request_id is not null;

-- 3) 어르신이 "도와주세요"를 누르신다. 'ok' / 'not_connected'
--    아직 '확인함'이 안 된 요청이 3시간 안에 있으면 새로 만들지 않는다 (여러 번 누르셔도 하나) [가정: 3시간]
create function public.elder_help(p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_elder_id uuid;
  v_operator_id uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'not_connected';
  end if;

  select d.elder_id, e.operator_id into v_elder_id, v_operator_id
  from public.elder_devices d
  join public.elders e on e.id = d.elder_id
  where d.token_hash = p_token_hash and d.revoked_at is null;

  if v_elder_id is null then
    return 'not_connected';
  end if;

  if not exists (
    select 1 from public.help_requests h
    where h.elder_id = v_elder_id
      and h.handled_at is null
      and h.requested_at > now() - interval '3 hours'
  ) then
    insert into public.help_requests (operator_id, elder_id) values (v_operator_id, v_elder_id);
  end if;

  update public.elder_devices set last_seen_at = now() where token_hash = p_token_hash;
  return 'ok';
end;
$$;

revoke execute on function public.elder_help(text) from public;
grant execute on function public.elder_help(text) to anon, authenticated;

-- 4) 어르신 화면: 최근 7일에 정해 두신 지정인께 연락드린 일 (몰래 알리지 않기, D13) [가정: 7일]
create function public.elder_notices(p_token_hash text)
returns table (guardian_name text, kind text, send_date date)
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
    select distinct g.call_name, m.kind, m.send_date
    from public.messages m
    join public.guardians g on g.id = m.guardian_id
    where m.elder_id = v_elder_id
      and m.status = 'sent'
      and m.send_date between v_today - 7 and v_today
    order by m.send_date desc;
end;
$$;

revoke execute on function public.elder_notices(text) from public;
grant execute on function public.elder_notices(text) to anon, authenticated;
