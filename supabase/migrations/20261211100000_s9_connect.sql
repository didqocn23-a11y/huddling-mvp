-- S9. 첫 만남에서 발신인이 연결 코드를 만들고, 어르신 휴대폰 웹앱에 넣어 연결한다
-- 만드는 것: connect_codes(연결 코드), elder_devices(어르신 기기), connect_failures(틀린 시도),
--           권한(RLS), 함수 3개(코드 만들기·연결하기·내 이름 확인)
-- 어르신은 로그인하지 않는다(D18). 어르신 화면은 표를 직접 읽거나 쓰지 못하고, 아래 함수로만 쓴다.
-- 기기 열쇠는 저장하지 않고, 되돌릴 수 없게 바꾼 값(SHA-256)만 저장한다.

-- 1) 연결 코드: 6자리, 24시간, 한 번만
create table public.connect_codes (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users (id) on delete cascade, -- 만든 발신인
  elder_id uuid not null references public.elders (id) on delete cascade,
  code text not null check (code ~ '^[0-9]{6}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- 아직 안 쓴 코드끼리는 겹치지 않는다
create unique index connect_codes_unused_code_idx on public.connect_codes (code) where used_at is null;
create index connect_codes_elder_id_idx on public.connect_codes (elder_id);

-- 2) 어르신 기기
create table public.elder_devices (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'), -- 기기 열쇠를 바꾼 값
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz                                     -- 연결 끊은 때
);

create index elder_devices_elder_id_idx on public.elder_devices (elder_id);

-- 3) 틀린 코드 시도 (마구 넣어 보기를 막는다. 누가 했는지는 남기지 않는다)
create table public.connect_failures (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now()
);

create index connect_failures_created_at_idx on public.connect_failures (created_at);

-- 4) 권한(RLS)
alter table public.connect_codes enable row level security;
alter table public.elder_devices enable row level security;
alter table public.connect_failures enable row level security;

create policy "발신인은 자기 어르신의 연결 코드만 본다"
  on public.connect_codes for select to authenticated
  using (operator_id = (select auth.uid()));

create policy "발신인은 자기 어르신의 기기만 본다"
  on public.elder_devices for select to authenticated
  using (operator_id = (select auth.uid()));

create policy "발신인은 자기 어르신의 기기만 고친다 (연결 끊기)"
  on public.elder_devices for update to authenticated
  using (operator_id = (select auth.uid()))
  with check (operator_id = (select auth.uid()));

-- connect_failures에는 규칙을 만들지 않는다 → 아무도 직접 보거나 바꿀 수 없다.
-- 코드 넣기·기기 넣기 규칙도 만들지 않는다 → 아래 함수로만 넣는다.

-- 5) 연결 코드 만들기 (발신인이 부른다)
-- 그 어르신의 아직 안 쓴 코드는 바로 끝내고, 새 6자리를 만든다.
create function public.create_connect_code(p_elder_id uuid)
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_code text;
  v_expires timestamptz := now() + interval '24 hours';
  v_tries int := 0;
begin
  if v_user_id is null then
    raise exception '로그인이 필요해요' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.elders e
    where e.id = p_elder_id and e.operator_id = v_user_id
  ) then
    raise exception '볼 수 없는 어르신이에요' using errcode = '42501';
  end if;

  -- 이전 코드는 더 못 쓰게
  update public.connect_codes c
  set expires_at = least(c.expires_at, now())
  where c.elder_id = p_elder_id and c.used_at is null;

  loop
    v_tries := v_tries + 1;
    v_code := lpad((abs(hashtextextended(gen_random_uuid()::text, 0)) % 1000000)::text, 6, '0');
    begin
      insert into public.connect_codes (operator_id, elder_id, code, expires_at)
      values (v_user_id, p_elder_id, v_code, v_expires);
      exit;
    exception when unique_violation then
      if v_tries >= 20 then
        raise exception '코드를 만들지 못했어요' using errcode = '55000';
      end if;
    end;
  end loop;

  return query select v_code, v_expires;
end;
$$;

revoke execute on function public.create_connect_code(uuid) from public, anon;
grant execute on function public.create_connect_code(uuid) to authenticated;

-- 6) 코드로 연결하기 (어르신 화면이 부른다, 로그인 없음)
-- 돌려주는 값: 'ok' 연결됨 / 'wrong' 맞지 않음 / 'expired' 시간 지남 / 'busy' 틀린 시도가 너무 많음
create function public.connect_elder(p_code text, p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.connect_codes%rowtype;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'wrong';
  end if;

  -- 10분 동안 틀린 시도가 30번을 넘으면 잠시 막는다
  if (select count(*) from public.connect_failures f
      where f.created_at > now() - interval '10 minutes') >= 30 then
    return 'busy';
  end if;

  if p_code is null or p_code !~ '^[0-9]{6}$' then
    insert into public.connect_failures default values;
    return 'wrong';
  end if;

  select * into v_row
  from public.connect_codes c
  where c.code = p_code and c.used_at is null
  for update;

  if not found then
    insert into public.connect_failures default values;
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

revoke execute on function public.connect_elder(text, text) from public;
grant execute on function public.connect_elder(text, text) to anon, authenticated;

-- 7) 연결된 기기면 어르신 부르는 이름을 돌려준다 (어르신 화면이 부른다)
-- 끊긴 기기·모르는 기기면 아무것도 돌려주지 않는다.
create function public.elder_me(p_token_hash text)
returns table (call_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device_id uuid;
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
    select e.call_name
    from public.elder_devices d
    join public.elders e on e.id = d.elder_id
    where d.id = v_device_id;
end;
$$;

revoke execute on function public.elder_me(text) from public;
grant execute on function public.elder_me(text) to anon, authenticated;
