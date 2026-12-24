-- 발신인도 '아예 멈춤'을 할 수 있게 (D12 고침, 12/24 사용자 "추천대로 만들어", PM·UX 검토)
-- 어르신이 크롬에서 알림을 막으면 어르신 혼자 풀기 어렵다 → 끄는 길은 앱 안에만:
-- 어르신은 [이제 그만 받을래요], 전화로 "그만할래" 하신 분은 발신인이 [알림 멈추기].
-- 누가 멈췄는지 남긴다 (실험 지표는 어르신이 누르신 것만 센다, 어르신 화면에도 보인다).

alter table public.elders
  add column stopped_by text check (stopped_by in ('elder', 'sender'));
-- 이미 멈춘 분은 모두 어르신이 누르신 것
update public.elders set stopped_by = 'elder' where status = 'stopped';

alter table public.stop_events
  add column stopped_by text not null default 'elder' check (stopped_by in ('elder', 'sender'));

-- 어르신 '이제 그만 받을래요': '아예'면 stopped_by = 'elder' (나머지는 s21과 같음)
create or replace function public.elder_stop(p_token_hash text, p_mode text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device record;
  v_status text;
  v_paused date;
  v_month date := public.kst_month_start();
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return 'not_connected';
  end if;
  if p_mode is null or p_mode not in ('month', 'all') then
    return 'bad';
  end if;

  select e.status, e.paused_month into v_status, v_paused
  from public.elders e where e.id = v_device.elder_id for update;

  if p_mode = 'all' then
    if v_status <> 'stopped' then
      update public.elders
      set status = 'stopped', stopped_at = now(), paused_month = null, stopped_by = 'elder'
      where id = v_device.elder_id;
      insert into public.stop_events (operator_id, elder_id, mode, stopped_by)
      values (v_device.operator_id, v_device.elder_id, 'all', 'elder');
    end if;
  elsif v_status <> 'stopped' then
    update public.elders
    set status = 'paused_month', paused_month = v_month
    where id = v_device.elder_id;
    if not (v_status = 'paused_month' and v_paused = v_month) then
      insert into public.stop_events (operator_id, elder_id, mode, stopped_by)
      values (v_device.operator_id, v_device.elder_id, 'month', 'elder');
    end if;
  end if;

  update public.elder_devices set last_seen_at = now() where id = v_device.device_id;
  return 'ok';
end;
$$;

-- 발신인 [알림 멈추기]: 내 어르신만. 'ok' / 'not_found'. 이미 멈췄으면 그대로 'ok'.
create function public.sender_stop(p_elder_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_operator uuid;
begin
  select e.status, e.operator_id into v_status, v_operator
  from public.elders e
  where e.id = p_elder_id and e.operator_id = (select auth.uid())
  for update;
  if v_operator is null then
    return 'not_found';
  end if;
  if v_status <> 'stopped' then
    update public.elders
    set status = 'stopped', stopped_at = now(), paused_month = null, stopped_by = 'sender'
    where id = p_elder_id;
    insert into public.stop_events (operator_id, elder_id, mode, stopped_by)
    values (v_operator, p_elder_id, 'all', 'sender');
  end if;
  return 'ok';
end;
$$;

revoke execute on function public.sender_stop(uuid) from public, anon;
grant execute on function public.sender_stop(uuid) to authenticated;

-- 어르신 화면: 누가 멈췄는지도 돌려준다 (칸이 늘어서 지우고 다시 만든다)
drop function public.elder_me(text);

create function public.elder_me(p_token_hash text)
returns table(
  call_name text,
  status text,
  sender_label text,
  family boolean,
  family_ok boolean,
  stopped_by text
)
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
      -- 지난달에 '이번 달만' 쉬셨으면 이번 달은 진행 중
      case
        when e.status = 'paused_month' and (e.paused_month is null or e.paused_month < v_month)
          then 'active'
        else e.status
      end,
      e.sender_label,
      e.family,
      e.family_ok_at is not null,
      e.stopped_by
    from public.elder_devices d
    join public.elders e on e.id = d.elder_id
    where d.id = v_device_id;
end;
$$;

revoke execute on function public.elder_me(text) from public;
grant execute on function public.elder_me(text) to anon, authenticated;
