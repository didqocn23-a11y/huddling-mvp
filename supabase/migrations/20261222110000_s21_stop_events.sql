-- S21. 지표: '이번 달만 쉼'·'아예 멈춤'을 몇 번 누르셨는지 세려고 기록을 남긴다 (PRD 5장, D16, 12/22 사용자 "추천으로 해")
-- 지금까지는 어르신 상태만 바뀌고 기록이 남지 않았다. 이 기록은 오늘부터 쌓인다.
-- 어르신이 누르실 때 자동으로 남는다 (발신인 일은 늘지 않는다). 발신인은 자기 어르신 것만 읽는다.

create table public.stop_events (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  mode text not null check (mode in ('month', 'all')), -- 이번 달만 / 아예
  created_at timestamptz not null default now()
);

create index stop_events_elder_id_idx on public.stop_events (elder_id);
create index stop_events_operator_id_idx on public.stop_events (operator_id);

alter table public.stop_events enable row level security;

create policy "발신인은 자기 어르신의 멈춤 기록만 본다"
  on public.stop_events for select to authenticated
  using (operator_id = (select auth.uid()));

revoke all on public.stop_events from anon;
revoke insert, update, delete on public.stop_events from authenticated;

-- 어르신 '이제 그만 받을래요' (db_cleanup과 같음 + 상태가 실제로 바뀔 때 기록)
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
    update public.elders
    set status = 'stopped', stopped_at = now(), paused_month = null
    where id = v_device.elder_id;
    if v_status <> 'stopped' then
      insert into public.stop_events (operator_id, elder_id, mode)
      values (v_device.operator_id, v_device.elder_id, 'all');
    end if;
  elsif v_status <> 'stopped' then
    update public.elders
    set status = 'paused_month', paused_month = v_month
    where id = v_device.elder_id;
    if not (v_status = 'paused_month' and v_paused = v_month) then
      insert into public.stop_events (operator_id, elder_id, mode)
      values (v_device.operator_id, v_device.elder_id, 'month');
    end if;
  end if;

  update public.elder_devices set last_seen_at = now() where id = v_device.device_id;
  return 'ok';
end;
$$;
