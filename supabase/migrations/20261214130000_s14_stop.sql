-- S14. 어르신이 "이제 그만 받을래요"를 누르시면 멈추고 한 번만 되묻는다 (decisions D12·D21, 지킬 것 3)
-- 만드는 것: elders.sender_label(어르신이 발신인을 부르는 이름), elders.stopped_at,
--           elder_me가 상태와 발신인 이름도 돌려줌, 어르신 기기용 DB 함수 elder_stop
-- 12/14 사용자 결정:
--   - 발신인 이름은 어르신마다 '저를 부르는 이름' 칸에 둔다 (예: 수수, 복지관 김 선생님).
--   - '아예 그만할게요'는 누른 즉시 멈춘다 (PRD '다음 날부터'보다 빨리 멈추는 쪽).
--   - '이번 달만'은 다음 달 1일부터 저절로 다시 진행 중으로 본다 (그달 1일을 paused_month에 적는다).

-- 1) 칸 둘
alter table public.elders
  add column sender_label text
    check (sender_label is null or char_length(sender_label) between 1 and 20),
  add column stopped_at timestamptz;

-- 2) elder_me: 이름 + 오늘 기준 상태 + 발신인 이름 (돌려주는 모양이 바뀌어 지우고 다시 만든다)
drop function public.elder_me(text);

create function public.elder_me(p_token_hash text)
returns table (call_name text, status text, sender_label text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device_id uuid;
  v_month date := date_trunc('month', (now() at time zone 'Asia/Seoul'))::date;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return;
  end if;

  select d.id into v_device_id
  from public.elder_devices d
  where d.token_hash = p_token_hash and d.revoked_at is null;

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
      e.sender_label
    from public.elder_devices d
    join public.elders e on e.id = d.elder_id
    where d.id = v_device_id;
end;
$$;

revoke execute on function public.elder_me(text) from public;
grant execute on function public.elder_me(text) to anon, authenticated;

-- 3) 어르신이 멈추신다. p_mode: 'month'(이번 달만) / 'all'(아예). 'ok' / 'not_connected' / 'bad'
--    다시 시작은 발신인만 한다 (D12).
create function public.elder_stop(p_token_hash text, p_mode text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_elder_id uuid;
  v_status text;
  v_month date := date_trunc('month', (now() at time zone 'Asia/Seoul'))::date;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'not_connected';
  end if;
  if p_mode is null or p_mode not in ('month', 'all') then
    return 'bad';
  end if;

  select d.elder_id, e.status into v_elder_id, v_status
  from public.elder_devices d
  join public.elders e on e.id = d.elder_id
  where d.token_hash = p_token_hash and d.revoked_at is null
  for update of e;

  if v_elder_id is null then
    return 'not_connected';
  end if;

  if p_mode = 'all' then
    update public.elders
    set status = 'stopped', stopped_at = now(), paused_month = null
    where id = v_elder_id;
  elsif v_status <> 'stopped' then
    -- 이미 아예 멈추셨으면 '이번 달만'으로 되돌리지 않는다
    update public.elders
    set status = 'paused_month', paused_month = v_month
    where id = v_elder_id;
  end if;

  update public.elder_devices set last_seen_at = now() where token_hash = p_token_hash;
  return 'ok';
end;
$$;

revoke execute on function public.elder_stop(text, text) from public;
grant execute on function public.elder_stop(text, text) to anon, authenticated;
