-- S10. 어르신 웹앱을 홈 화면에 추가하고 알림을 허용한다
-- 만드는 것: push_subscriptions(알림 구독 = 그 휴대폰 크롬으로 알림을 보낼 주소), 권한(RLS),
--           함수 elder_save_push(어르신 화면이 구독을 저장)
-- 어르신 화면은 표를 직접 못 쓰고, 기기 열쇠가 맞을 때만 함수로 저장한다 (D18).
-- 발신인은 자기 어르신 것만 보고, '닿지 않음' 표시(failed_at)만 바꿀 수 있다.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  device_id uuid not null references public.elder_devices (id) on delete cascade,
  endpoint text not null unique                       -- 알림을 보낼 주소 (브라우저 회사가 줌)
    check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 20 and 200), -- 알림 내용을 잠그는 값
  auth text not null check (length(auth) between 8 and 100),
  created_at timestamptz not null default now(),
  failed_at timestamptz                               -- 보내기 실패해서 '닿지 않음'이 된 때
);

create index push_subscriptions_device_id_idx on public.push_subscriptions (device_id);
create index push_subscriptions_elder_id_idx on public.push_subscriptions (elder_id);

alter table public.push_subscriptions enable row level security;

create policy "발신인은 자기 어르신의 알림 구독만 본다"
  on public.push_subscriptions for select to authenticated
  using (operator_id = (select auth.uid()));

create policy "발신인은 자기 어르신의 알림 구독만 고친다 ('닿지 않음' 표시)"
  on public.push_subscriptions for update to authenticated
  using (operator_id = (select auth.uid()))
  with check (operator_id = (select auth.uid()));

-- 고칠 수 있는 칸은 failed_at 하나뿐이다. 넣기·지우기 규칙은 없다 → 아래 함수로만 넣는다.
revoke insert, update, delete on public.push_subscriptions from anon, authenticated;
grant update (failed_at) on public.push_subscriptions to authenticated;

-- 어르신 화면이 알림 구독을 저장한다 (로그인 없음).
-- 돌려주는 값: 'ok' 저장됨 / 'not_connected' 연결 안 된(끊긴) 기기 / 'bad' 값이 이상함
-- 같은 주소가 이미 있으면 이 기기 것으로 바꾸고 '닿지 않음'을 지운다 (다시 켠 경우).
create function public.elder_save_push(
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
  v_device public.elder_devices%rowtype;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'not_connected';
  end if;

  select * into v_device
  from public.elder_devices d
  where d.token_hash = p_token_hash and d.revoked_at is null;

  if not found then
    return 'not_connected';
  end if;

  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000
     or p_p256dh is null or length(p_p256dh) not between 20 and 200
     or p_auth is null or length(p_auth) not between 8 and 100 then
    return 'bad';
  end if;

  insert into public.push_subscriptions (operator_id, elder_id, device_id, endpoint, p256dh, auth)
  values (v_device.operator_id, v_device.elder_id, v_device.id, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set operator_id = excluded.operator_id,
        elder_id = excluded.elder_id,
        device_id = excluded.device_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        failed_at = null;

  update public.elder_devices set last_seen_at = now() where id = v_device.id;

  return 'ok';
end;
$$;

revoke execute on function public.elder_save_push(text, text, text, text) from public;
grant execute on function public.elder_save_push(text, text, text, text) to anon, authenticated;
