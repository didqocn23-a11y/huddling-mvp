-- 보안 묶음 (12/23 보안 검토, 사용자 허락 "어")
--   1) 연결을 끊으면 그 기기의 알림 주소를 지우고 기기 열쇠를 못 쓰는 값으로 바꾼다
--      (줄은 남긴다: '알림 끊김'을 발신인에게 알리는 G7이 쓴다. 이름·번호 같은 개인정보는 없는 줄)
--   2) 지정인 한 명만 지울 수 있게 (제3자라 동의를 거두면 번호를 지운다). 그 지정인에게 간 문자 기록도 같이 지워진다
--   3) 오래된 기록 자동 지우기 purge_old_records: 매일 서버 작업이 부른다. 120일 [가정: 날수]
--   4) 연결 코드 틀린 횟수를 휴대폰(접속)마다 따로 센다. 서버만 부를 수 있게 해서 값을 속이지 못하게 한다

-- 1) 연결 끊기
create function public.elder_devices_on_revoke()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.revoked_at is null and new.revoked_at is not null then
    -- 아무도 모르는 값으로 바꿔서, 그 휴대폰에 남은 열쇠로는 다시 열 수 없다
    new.token_hash := encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex');
    delete from public.push_subscriptions where device_id = new.id;
  end if;
  return new;
end;
$$;

revoke execute on function public.elder_devices_on_revoke() from public, anon, authenticated;

create trigger elder_devices_on_revoke
  before update on public.elder_devices
  for each row execute function public.elder_devices_on_revoke();

-- 이미 끊긴 기기도 같은 상태로
delete from public.push_subscriptions s
  using public.elder_devices d
  where s.device_id = d.id and d.revoked_at is not null;
update public.elder_devices
  set token_hash = encode(sha256(convert_to(gen_random_uuid()::text || id::text, 'UTF8')), 'hex')
  where revoked_at is not null;

-- 2) 지정인 지우기 (자기 지정인만)
create policy "운영자는 자기 지정인만 지운다"
  on public.guardians
  for delete
  to authenticated
  using (operator_id = (select auth.uid()));

-- 3) 오래된 기록 자동 지우기. 몇 개 지웠는지만 돌려준다.
create function public.purge_old_records(p_days integer default 120)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cutoff date := (now() at time zone 'Asia/Seoul')::date - p_days;
  v_occ integer;
  v_msg integer;
  v_help integer;
  v_month integer;
  v_stop integer;
begin
  if p_days is null or p_days < 60 then
    raise exception '너무 짧은 날수' using errcode = '22023';
  end if;

  -- 물음 회차 (답·되돌린 답·문자 연결이 같이 지워진다)
  delete from public.occurrences where d0 < v_cutoff;
  get diagnostics v_occ = row_count;
  delete from public.messages where send_date < v_cutoff;
  get diagnostics v_msg = row_count;
  delete from public.help_requests where requested_at < v_cutoff::timestamptz and handled_at is not null;
  get diagnostics v_help = row_count;
  delete from public.month_checks where ask_date < v_cutoff;
  get diagnostics v_month = row_count;
  delete from public.stop_events where created_at < v_cutoff::timestamptz;
  get diagnostics v_stop = row_count;
  -- 연결 코드와 틀린 시도는 하루면 충분
  delete from public.connect_codes where expires_at < now() - interval '1 day';
  delete from public.connect_failures where created_at < now() - interval '1 day';

  return jsonb_build_object(
    'occurrences', v_occ, 'messages', v_msg, 'help_requests', v_help,
    'month_checks', v_month, 'stop_events', v_stop
  );
end;
$$;

revoke execute on function public.purge_old_records(integer) from public, anon, authenticated;
grant execute on function public.purge_old_records(integer) to service_role;

-- 4) 연결 코드: 접속마다 10분에 10번, 모두 합쳐 10분에 300번까지 틀릴 수 있다
alter table public.connect_failures add column client_hash text;
create index connect_failures_client_idx on public.connect_failures (client_hash, created_at);

-- 예전 함수 connect_elder(text, text)는 지금 배포된 앱(main)이 쓰고 있어서 아직 남긴다.
-- 새 코드가 main에 올라간 뒤 따로 지운다 (security_bundle_2).

create function public.connect_elder(p_code text, p_token_hash text, p_client_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.connect_codes%rowtype;
  v_client text := coalesce(p_client_hash, 'unknown');
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'wrong';
  end if;

  if (select count(*) from public.connect_failures f
      where f.client_hash = v_client and f.created_at > now() - interval '10 minutes') >= 10
     or (select count(*) from public.connect_failures f
      where f.created_at > now() - interval '10 minutes') >= 300 then
    return 'busy';
  end if;

  if p_code is null or p_code !~ '^[0-9]{6}$' then
    insert into public.connect_failures (client_hash) values (v_client);
    return 'wrong';
  end if;

  select * into v_row
  from public.connect_codes c
  where c.code = p_code and c.used_at is null
  for update;

  if not found then
    insert into public.connect_failures (client_hash) values (v_client);
    return 'wrong';
  end if;

  if v_row.expires_at <= now() then
    return 'expired';
  end if;

  update public.connect_codes set used_at = now() where id = v_row.id;

  insert into public.elder_devices (operator_id, elder_id, token_hash, last_seen_at)
  values (v_row.operator_id, v_row.elder_id, p_token_hash, now());

  return 'ok';
end;
$$;

-- 서버(앱의 서버 쪽)만 부른다. 휴대폰에서 바로 부르면 접속 값을 속일 수 있다
revoke execute on function public.connect_elder(text, text, text) from public, anon, authenticated;
grant execute on function public.connect_elder(text, text, text) to service_role;
