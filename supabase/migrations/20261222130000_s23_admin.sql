-- S23. 관리자(서비스를 운영하는 나)가 발신인 목록과 숫자만 본다. 정지는 Supabase에서 직접 한 줄 넣는다 (12/22 사용자 결정).
-- 어르신 이름·답·전화번호는 돌려주지 않는다 (D17·D19).

-- 1) 관리자 목록. 화면이나 API로는 읽기·쓰기 모두 막는다. 넣는 법은 docs/slices.md S23.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

-- 2) 발신인 정지. 줄이 있고 suspended_at이 차 있으면 정지. 발신인은 자기 줄만 읽을 수 있다(막힌 화면을 보이려고).
create table public.operator_status (
  operator_id uuid primary key references auth.users (id) on delete cascade,
  suspended_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.operator_status enable row level security;
create policy "read own status" on public.operator_status
  for select to authenticated using (operator_id = (select auth.uid()));
revoke all on public.operator_status from anon;
revoke insert, update, delete on public.operator_status from authenticated;

-- 3) 관리자인가
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 4) 발신인 목록과 숫자. 관리자가 아니면 빈 목록.
-- 이번 달 보낸 물음 = 어르신께 간 알림(지정인 문자 빼고) 중 보냄, 보낼 날이 이번 달(한국 시간).
create function public.admin_overview()
returns table (
  operator_id uuid,
  email text,
  joined_at timestamptz,
  last_sign_in_at timestamptz,
  elder_count integer,
  asks_this_month integer,
  suspended boolean,
  is_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with month as (
    select date_trunc('month', (now() at time zone 'Asia/Seoul'))::date as first_day
  )
  select
    u.id,
    u.email::text,
    u.created_at,
    u.last_sign_in_at,
    (select count(*)::int from public.elders e where e.operator_id = u.id),
    (select count(*)::int from public.messages m, month
      where m.operator_id = u.id and m.guardian_id is null and m.status = 'sent'
        and m.send_date >= month.first_day
        and m.send_date < (month.first_day + interval '1 month')::date),
    coalesce((select s.suspended_at is not null from public.operator_status s where s.operator_id = u.id), false),
    u.id = (select auth.uid())
  from auth.users u
  where public.is_admin()
  order by u.created_at;
$$;
revoke execute on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

-- 5) 어르신 화면: 이 기기를 연결한 발신인이 정지됐나. 정지면 물음 없는 날처럼 보인다 (12/22 UX 검토).
create function public.elder_sender_suspended(p_token_hash text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.elder_device_for(p_token_hash) d
    join public.operator_status s on s.operator_id = d.operator_id
    where s.suspended_at is not null
  );
$$;
revoke execute on function public.elder_sender_suspended(text) from public;
grant execute on function public.elder_sender_suspended(text) to anon, authenticated;
