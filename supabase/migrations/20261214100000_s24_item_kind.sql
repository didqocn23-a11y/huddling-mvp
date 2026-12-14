-- S24. 항목마다 종류 코드를 두고, 안부 문장·시점을 이름 대신 종류로 나눈다 (decisions D25)
-- 만드는 것: items.kind, greeting_lines.item_kind, 이름 → 종류 함수, 비어 있으면 채우는 장치
-- 종류 목록은 lib/item-kinds.ts와 같게 둔다. 어르신 화면에는 나오지 않는다.
-- 이미 배포된 화면(종류를 모르는 코드)이 항목을 넣어도 돌아가도록, 종류가 비면 이름을 보고 채운다.

-- 1) 이름 → 종류 (PRD 2장 목록. 목록에 없으면 null)
create or replace function public.item_kind_for_name(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case btrim(p_name)
    when '관리비' then 'management_fee'
    when '전기' then 'electricity'
    when '수도' then 'water'
    when '가스' then 'gas'
    when '월세' then 'rent'
    when '통신료' then 'telecom'
    when '보험료' then 'insurance'
    when '연납 보험료' then 'insurance'
    when '신용카드 대금' then 'card'
    when '대출 이자' then 'loan_interest'
    when '적금·적립식 투자' then 'savings'
    when '재산세' then 'property_tax'
    when '자동차세' then 'car_tax'
    else null
  end;
$$;

-- 2) 항목 종류
alter table public.items add column kind text;
update public.items set kind = coalesce(public.item_kind_for_name(name), 'other');
alter table public.items
  alter column kind set not null,
  add constraint items_kind_check check (kind in (
    'management_fee', 'electricity', 'water', 'gas', 'rent', 'telecom', 'insurance',
    'card', 'loan_interest', 'savings', 'property_tax', 'car_tax', 'other'
  ));

-- 종류 없이 넣으면 이름을 보고 채운다 (목록에 없으면 '그 밖')
create or replace function public.items_fill_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind is null then
    new.kind := coalesce(public.item_kind_for_name(new.name), 'other');
  end if;
  return new;
end;
$$;

create trigger items_fill_kind
  before insert on public.items
  for each row execute function public.items_fill_kind();

-- 3) 안부 문장 예시의 종류 (item_name은 이미 배포된 코드가 읽으므로 당분간 남긴다)
alter table public.greeting_lines add column item_kind text;
update public.greeting_lines
  set item_kind = public.item_kind_for_name(item_name)
  where item_name is not null;
alter table public.greeting_lines
  add constraint greeting_lines_item_kind_check check (item_kind is null or item_kind in (
    'management_fee', 'electricity', 'water', 'gas', 'rent', 'telecom', 'insurance',
    'card', 'loan_interest', 'savings', 'property_tax', 'car_tax', 'other'
  ));

create or replace function public.greeting_lines_fill_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.item_kind is null and new.item_name is not null then
    new.item_kind := public.item_kind_for_name(new.item_name);
  end if;
  return new;
end;
$$;

create trigger greeting_lines_fill_kind
  before insert or update of item_name on public.greeting_lines
  for each row execute function public.greeting_lines_fill_kind();
