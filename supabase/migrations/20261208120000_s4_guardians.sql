-- S4. 운영자가 지정인을 등록하고, 어르신께 견본을 보여 드려 동의를 받는다
-- 만드는 것: guardians(지정인) 표와 권한(RLS), elders에 견본 동의 칸 2개
-- 지정인은 웹앱에 들어오지 않는다 (안 만들 것 3). 알림만 받는다.

-- 1) 어르신: 견본 동의
alter table public.elders
  add column sample_consent_date date,                       -- 지정인 문자 견본에 동의하신 날
  add column hide_item_name boolean not null default false;  -- 지정인 문자에서 항목 이름 빼기

-- 2) 지정인 (어르신마다 0~2명)
create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,            -- 등록한 운영자
  elder_id uuid not null
    references public.elders (id) on delete cascade,         -- 어르신
  call_name text not null
    check (char_length(btrim(call_name)) between 1 and 20),  -- 부르는 이름 ("△△님께")
  phone text not null
    check (phone ~ '^[0-9]{10,11}$'),                        -- 전화번호 (숫자만)
  relation text not null
    check (relation in ('spouse', 'sibling', 'friend', 'child', 'other')), -- 배우자·형제·친구·자녀·그 밖
  consent_date date,                                         -- 지정인 본인이 동의한 날 (비면 알림 안 감)
  created_at timestamptz not null default now()
);

create index guardians_elder_id_idx on public.guardians (elder_id);
create index guardians_operator_id_idx on public.guardians (operator_id);

-- 3) 권한(RLS): 규칙에 맞는 줄만 보이고, 규칙이 없으면 아무것도 못 한다
alter table public.guardians enable row level security;

create policy "운영자는 자기 지정인만 본다"
  on public.guardians
  for select
  to authenticated
  using (operator_id = (select auth.uid()));

-- 넣을 때: 그 어르신이 내 어르신이고, 이미 2명이면 더 넣지 못한다
create policy "운영자는 자기 어르신에게 지정인을 2명까지 넣는다"
  on public.guardians
  for insert
  to authenticated
  with check (
    operator_id = (select auth.uid())
    and exists (
      select 1 from public.elders e
      where e.id = elder_id
        and e.operator_id = (select auth.uid())
    )
    and (
      select count(*) from public.guardians g
      where g.elder_id = guardians.elder_id
    ) < 2
  );

create policy "운영자는 자기 지정인만 고친다 (동의 날짜)"
  on public.guardians
  for update
  to authenticated
  using (operator_id = (select auth.uid()))
  with check (operator_id = (select auth.uid()));

-- 지우기 규칙은 만들지 않는다 → 지우기는 S18(전부 지우기)에서 만든다.
