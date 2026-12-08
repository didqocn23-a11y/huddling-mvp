-- S7. 운영자가 내일 아침 나갈 '다음 날 안부 문자'를 미리 본다
-- 만드는 것: holidays(공휴일), greeting_lines([1] 안부 예시), occurrences(회차),
--           messages(보낼 문자), message_occurrences(문자에 묶인 회차)와 권한(RLS)
-- 미리 보기는 그때그때 계산만 하고 저장하지 않는다. 회차·문자는 문안을 고칠 때(S7)와
-- 문자가 나갈 때(S8), 답을 기록할 때(S9) 저장된다 (decisions D8).

-- 1) 공휴일: operator_id가 비어 있으면 모두가 쓰는 기본 목록
create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid references auth.users (id) on delete cascade,
  date date not null,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  created_at timestamptz not null default now()
);

create unique index holidays_default_date_idx on public.holidays (date) where operator_id is null;

-- 실험 기간(2026-12 ~ 2027-03) 공휴일. 우주항공청 2027년 월력요항 기준 (2차 자료로 확인)
insert into public.holidays (date, name) values
  ('2026-12-25', '성탄절'),
  ('2027-01-01', '신정'),
  ('2027-02-06', '설날 연휴'),
  ('2027-02-07', '설날'),
  ('2027-02-08', '설날 연휴'),
  ('2027-02-09', '대체공휴일(설날)'),
  ('2027-03-01', '삼일절');

-- 2) [1] 안부 한 줄 예시: 돈 이야기는 하지 않는다 (PRD 3장)
--    item_name이 항목 이름과 같으면 그 항목에 먼저 쓴다. operator_id가 비면 기본 목록.
create table public.greeting_lines (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid references auth.users (id) on delete cascade,
  item_name text,
  text text not null check (char_length(btrim(text)) between 1 and 80),
  created_at timestamptz not null default now()
);

insert into public.greeting_lines (item_name, text) values
  ('가스', '날이 많이 추워졌어요. 보일러 따뜻하게 돌리고 계시죠?'),
  ('전기', '해가 짧아져서 불 켜는 시간이 빨라졌네요.'),
  ('수도', '따뜻한 물로 손 자주 씻으시고 감기 조심하세요.'),
  ('통신료', '요즘 반가운 분이랑 통화 한 통 하셨어요?'),
  ('관리비', '아파트 앞 길은 안 미끄러운가요? 나가실 때 조심하세요.'),
  ('신용카드 대금', '장 보러 다녀오셨어요? 요즘 귤이 달더라고요.'),
  ('보험료', '환절기라 건강 잘 챙기셔야 해요.');

-- 3) 회차: "이번 달 그 항목" 한 건
create table public.occurrences (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  due_date date not null,                                    -- 원래 나가는 날
  d0 date not null,                                          -- 주말·공휴일이면 옮긴 날
  state text not null default 'pending'
    check (state in ('pending', 'paid', 'unpaid', 'no_answer', 'resolved')), -- 확인 전 / 나갔어 / 미납 확인 / 답 없음 / 해결
  created_at timestamptz not null default now(),
  unique (item_id, due_date)
);

create index occurrences_elder_id_idx on public.occurrences (elder_id);

-- 4) 보낼 문자
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  guardian_id uuid references public.guardians (id) on delete cascade, -- 지정인에게 가는 문자만
  kind text not null,                                        -- 종류: 'ask_d1'(다음 날 묻기). 슬라이스마다 늘어난다
  send_date date not null,                                   -- 보낼 날
  send_time time not null,                                   -- 보낼 시간
  body text not null check (char_length(body) between 1 and 1000), -- 문안
  status text not null default 'preview'
    check (status in ('preview', 'needs_review', 'scheduled', 'sent', 'failed', 'canceled')),
  edited boolean not null default false,                     -- 운영자가 문안을 고쳤는지
  greeting_line_id uuid references public.greeting_lines (id) on delete set null,
  created_at timestamptz not null default now()
);

create index messages_elder_send_date_idx on public.messages (elder_id, send_date);
create index messages_operator_send_date_idx on public.messages (operator_id, send_date);

-- 5) 문자에 묶인 회차 (같은 날 여러 항목을 한 통으로)
create table public.message_occurrences (
  message_id uuid not null references public.messages (id) on delete cascade,
  occurrence_id uuid not null references public.occurrences (id) on delete cascade,
  operator_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  primary key (message_id, occurrence_id)
);

-- 6) 권한(RLS)
alter table public.holidays enable row level security;
alter table public.greeting_lines enable row level security;
alter table public.occurrences enable row level security;
alter table public.messages enable row level security;
alter table public.message_occurrences enable row level security;

-- 공휴일·안부 예시: 기본 목록과 내 것만 본다 (더하기·빼기는 S5에서)
create policy "공휴일은 기본 목록과 내 것만 본다"
  on public.holidays for select to authenticated
  using (operator_id is null or operator_id = (select auth.uid()));

create policy "안부 예시는 기본 목록과 내 것만 본다"
  on public.greeting_lines for select to authenticated
  using (operator_id is null or operator_id = (select auth.uid()));

-- 회차: 내 어르신·내 항목으로만
create policy "운영자는 자기 회차만 본다"
  on public.occurrences for select to authenticated
  using (operator_id = (select auth.uid()));

create policy "운영자는 자기 항목의 회차만 만든다"
  on public.occurrences for insert to authenticated
  with check (
    operator_id = (select auth.uid())
    and exists (
      select 1 from public.items i
      where i.id = occurrences.item_id
        and i.elder_id = occurrences.elder_id   -- items에도 elder_id가 있어서 바깥 줄을 밝혀 적는다
        and i.operator_id = (select auth.uid())
    )
  );

create policy "운영자는 자기 회차만 고친다"
  on public.occurrences for update to authenticated
  using (operator_id = (select auth.uid()))
  with check (operator_id = (select auth.uid()));

-- 문자: 내 어르신에게 가는 것만
create policy "운영자는 자기 문자만 본다"
  on public.messages for select to authenticated
  using (operator_id = (select auth.uid()));

create policy "운영자는 자기 어르신에게 가는 문자만 만든다"
  on public.messages for insert to authenticated
  with check (
    operator_id = (select auth.uid())
    and exists (
      select 1 from public.elders e
      where e.id = elder_id
        and e.operator_id = (select auth.uid())
    )
  );

create policy "운영자는 자기 문자만 고친다"
  on public.messages for update to authenticated
  using (operator_id = (select auth.uid()))
  with check (operator_id = (select auth.uid()));

-- 아직 미리 보기인 문자만 지울 수 있다 (처음 문안으로 되돌리기)
create policy "운영자는 미리 보기 문자만 지운다"
  on public.messages for delete to authenticated
  using (operator_id = (select auth.uid()) and status = 'preview');

-- 문자에 묶인 회차
create policy "운영자는 자기 묶음만 본다"
  on public.message_occurrences for select to authenticated
  using (operator_id = (select auth.uid()));

create policy "운영자는 자기 문자에만 회차를 묶는다"
  on public.message_occurrences for insert to authenticated
  with check (
    operator_id = (select auth.uid())
    and exists (
      select 1 from public.messages m
      where m.id = message_id and m.operator_id = (select auth.uid())
    )
    and exists (
      select 1 from public.occurrences o
      where o.id = occurrence_id and o.operator_id = (select auth.uid())
    )
  );
