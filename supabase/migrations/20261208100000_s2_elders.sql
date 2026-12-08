-- S2. 운영자가 첫 만남에서 어르신을 등록한다
-- 만드는 것: elders(어르신) 표와 권한(RLS)
-- 저장하지 않는 것: 실명 전체, 주소, 생년월일 (decisions D4)

create table public.elders (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,            -- 등록한 운영자
  call_name text not null
    check (char_length(btrim(call_name)) between 1 and 20),  -- 부르는 이름 ("○○님")
  phone text not null
    check (phone ~ '^[0-9]{10,11}$'),                        -- 전화번호 (숫자만)
  contact_time time not null
    check (contact_time between '08:00' and '21:00'
           and extract(minute from contact_time) in (0, 30)), -- 연락 편한 시간 (30분 단위)
  first_notice_days smallint not null default 7
    check (first_notice_days in (7, 14)),                    -- 지정인 첫 알림 1주(7) / 2주(14)
  notify_on_stop boolean not null default false,             -- 아예 멈추면 지정인에게 알림
  status text not null default 'active'
    check (status in ('active', 'paused_month', 'stopped')), -- 진행 중 / 이번 달 쉼 / 멈춤
  paused_month date,                                         -- 쉬는 달 (그달 1일)
  age_band text
    check (age_band in ('60-64', '65-74', '75+')),           -- 실험 표시: 나이대 (비워 둘 수 있음)
  lives_alone boolean not null default false,                -- 실험 표시: 혼자 사심
  vision_hearing boolean not null default false,             -- 실험 표시: 눈·귀 불편
  created_at timestamptz not null default now()
);

create index elders_operator_id_idx on public.elders (operator_id);

-- 권한(RLS): 규칙에 맞는 줄만 보이고, 규칙이 없으면 아무것도 못 한다
alter table public.elders enable row level security;

create policy "운영자는 자기 어르신만 본다"
  on public.elders
  for select
  to authenticated
  using (operator_id = (select auth.uid()));

create policy "운영자는 자기 이름으로만 어르신을 등록한다"
  on public.elders
  for insert
  to authenticated
  with check (operator_id = (select auth.uid()));

create policy "운영자는 자기 어르신만 고친다"
  on public.elders
  for update
  to authenticated
  using (operator_id = (select auth.uid()))
  with check (operator_id = (select auth.uid()));

-- 지우기 규칙은 만들지 않는다 → 지우기는 S18(전부 지우기)에서 만든다.
