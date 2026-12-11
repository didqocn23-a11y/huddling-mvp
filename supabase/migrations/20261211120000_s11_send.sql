-- S11. 정해진 시간에 '다음 날 안부' 알림이 어르신께 간다
-- 만드는 것:
--   1) messages에 칸 셋: channel(앱 알림/손 기록), sent_at(보낸 때), fail_reason(안 간 까닭)
--   2) 어르신 한 분께 하루 '다음 날 묻기'는 한 통만 (두 번 보내지 않게)
--   3) 10분 주소의 비밀 값: DB 금고(vault)에서 만들고, 사람도 코드도 값을 보지 않는다.
--      Supabase가 주소를 부를 때 이 값을 붙이고, 주소는 check_cron_secret으로 맞는지 묻는다.
--   4) 10분마다 우리 주소를 부르는 정해진 실행(pg_cron + pg_net)

-- 1) 보낸 결과 칸
alter table public.messages
  add column channel text check (channel in ('push', 'manual')),  -- 앱 알림 / 발신인 손 기록
  add column sent_at timestamptz,                                  -- 보낸 때
  add column fail_reason text                                      -- 안 간 까닭
    check (fail_reason in ('no_device', 'push_gone', 'push_error', 'forbidden'));
-- 'scheduled'는 이제 "보내는 중"이라는 뜻으로 쓴다 (보내기 직전에 잡아 둠)

-- 2) 하루 한 통
create unique index messages_one_ask_per_day_idx
  on public.messages (elder_id, send_date, kind)
  where guardian_id is null;

-- 3) 비밀 값
create extension if not exists pg_net;
create extension if not exists pg_cron;

select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'send_asks_secret',
  'S11 10분 주소를 부를 때 붙이는 비밀 값'
);

-- 주소가 받은 값이 맞는지만 알려 준다. 값 자체는 돌려주지 않는다. 서버 전용 열쇠로만 부를 수 있다.
create function public.check_cron_secret(p_secret text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select coalesce(p_secret is not null and length(p_secret) = 64 and exists (
    select 1 from vault.decrypted_secrets s
    where s.name = 'send_asks_secret' and s.decrypted_secret = p_secret
  ), false);
$$;

revoke execute on function public.check_cron_secret(text) from public, anon, authenticated;
grant execute on function public.check_cron_secret(text) to service_role;

-- 4) 10분마다 부르기 (시각은 세계 표준시 기준이지만 10분마다라 상관없다)
select cron.schedule(
  's11-send-asks',
  '*/10 * * * *',
  $job$
    select net.http_post(
      url := 'https://huddling-mvp-delta.vercel.app/api/cron/send-asks',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          select decrypted_secret from vault.decrypted_secrets where name = 'send_asks_secret'
        )
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000
    );
  $job$
);
