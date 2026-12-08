-- S3. 운영자가 어르신과 꼬박꼬박 나가는 돈을 짚어 항목을 넣는다
-- 만드는 것: items(항목) 표와 권한(RLS)
-- 만들지 않는 것: 금액, 잔액, 계좌·카드 번호 칸 (안 만들 것 2, 지킬 것 1, decisions D6)

create table public.items (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,            -- 등록한 운영자
  elder_id uuid not null
    references public.elders (id) on delete cascade,         -- 어르신
  name text not null
    check (char_length(btrim(name)) between 1 and 20),       -- 항목 이름 (관리비, 재산세 …)
  institution text not null
    check (char_length(btrim(institution)) between 1 and 20), -- 은행·카드사 이름 (문자의 "농협에서")
  repeat text not null
    check (repeat in ('monthly', 'yearly')),                 -- 매달 / 해마다
  due_day smallint not null
    check (due_day between 1 and 31),                        -- 나가는 날
  due_month smallint
    check (due_month between 1 and 12),                      -- 해마다일 때 월
  is_tax boolean not null default false,                     -- 세금 (D-3 미리 알림 대상)
  active boolean not null default true,                      -- 켜짐 / 꺼짐 (지우지 않음)
  created_at timestamptz not null default now(),
  -- 매달이면 월이 없고, 해마다면 월이 있으며 그 달에 있는 날이어야 한다 (2월 29일은 받음)
  constraint items_due_shape check (
    (repeat = 'monthly' and due_month is null)
    or (
      repeat = 'yearly' and due_month is not null
      and due_day <= case
        when due_month = 2 then 29
        when due_month in (4, 6, 9, 11) then 30
        else 31
      end
    )
  )
);

create index items_elder_id_idx on public.items (elder_id);
create index items_operator_id_idx on public.items (operator_id);

-- 권한(RLS): 규칙에 맞는 줄만 보이고, 규칙이 없으면 아무것도 못 한다
alter table public.items enable row level security;

create policy "운영자는 자기 항목만 본다"
  on public.items
  for select
  to authenticated
  using (operator_id = (select auth.uid()));

-- 넣을 때는 그 어르신도 내 어르신이어야 한다 (남의 어르신에게 항목을 붙이지 못함)
create policy "운영자는 자기 어르신에게만 항목을 넣는다"
  on public.items
  for insert
  to authenticated
  with check (
    operator_id = (select auth.uid())
    and exists (
      select 1 from public.elders e
      where e.id = elder_id
        and e.operator_id = (select auth.uid())
    )
  );

create policy "운영자는 자기 항목만 고친다 (켜기·끄기)"
  on public.items
  for update
  to authenticated
  using (operator_id = (select auth.uid()))
  with check (operator_id = (select auth.uid()));

-- 지우기 규칙은 만들지 않는다 → 항목은 끄기만 하고, 지우기는 S18(전부 지우기)에서 만든다.
