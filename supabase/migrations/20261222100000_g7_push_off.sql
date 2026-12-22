-- G7. 어르신 알림이 끊긴 것을 발신인이 보내는 날 전에 먼저 안다 (guidelines G7, 12/22 사용자 "추천으로 해")
-- 만드는 것:
--   elder_devices.push_off / push_off_at : 어르신 화면을 열었는데 알림을 받을 수 없던 까닭과 때
--     'denied'      = 휴대폰에서 이 화면 알림을 '차단'함 (설정에서 풀어야 함)
--     'unsupported' = 이 화면(브라우저)에서는 알림을 켤 수 없음
--   elder_push_off(기기 열쇠, 까닭) : 어르신 화면이 위 사실을 알린다. 그 기기의 알림 주소는 모두 '안 닿음'이 된다.
--   elder_save_push : 알림 주소를 다시 저장하면(= 다시 허용) 위 표시를 지운다.
-- 발신인은 표시를 읽기만 한다 (기존 '자기 어르신의 기기만 본다' 규칙).

alter table public.elder_devices
  add column push_off text check (push_off in ('denied', 'unsupported')),
  add column push_off_at timestamptz;

-- 발신인이 고칠 수 있는 칸은 '연결 끊기'(revoked_at) 하나뿐이다. 새 칸은 함수로만 바꾼다.
-- (앞서는 표 전체 고치기 권한이 열려 있었다. 자기 어르신 것만이라 위험은 작았지만 좁힌다.)
revoke update on public.elder_devices from anon, authenticated;
grant update (revoked_at) on public.elder_devices to authenticated;

-- 돌려주는 값: 'ok' / 'not_connected' 연결 안 된(끊긴) 기기 / 'bad' 까닭이 이상함
create function public.elder_push_off(p_token_hash text, p_reason text)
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
  if p_reason is null or p_reason not in ('denied', 'unsupported') then
    return 'bad';
  end if;

  update public.elder_devices
    set push_off = p_reason,
        push_off_at = case when push_off is distinct from p_reason then now() else push_off_at end,
        last_seen_at = now()
    where id = v_device.device_id;

  -- 이 기기로는 알림이 안 닿는다
  update public.push_subscriptions
    set failed_at = now()
    where device_id = v_device.device_id and failed_at is null;

  return 'ok';
end;
$$;

revoke execute on function public.elder_push_off(text, text) from public;
grant execute on function public.elder_push_off(text, text) to anon, authenticated;

-- 알림 주소를 다시 저장하면 '알림 받을 수 없음' 표시를 지운다 (그 밖은 b_bundle과 같음)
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

  update public.elder_devices
    set last_seen_at = now(), push_off = null, push_off_at = null
    where id = v_device.device_id;
  return 'ok';
end;
$$;
