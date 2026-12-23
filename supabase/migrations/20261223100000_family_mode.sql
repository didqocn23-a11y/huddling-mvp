-- 가족 1대1 모드 2단계 (D35, 12/23 사용자 허락)
--   1) 어르신마다 가족 여부·호칭·'같이 보기' 동의 시각 칸 (기본은 가족 아님 → 지금 앱은 그대로)
--   2) 동의 시각은 어르신 기기만 적는다 (발신인이 대신 적지 못하게)
--   3) 어르신 화면 함수 elder_me가 가족 여부·자녀 이름·동의 여부도 돌려준다
--   4) 어르신이 [괜찮아요]를 누르시면 동의 시각을 적는 함수 elder_family_ok

-- 1) 칸
alter table public.elders
  add column family boolean not null default false,
  add column family_title text,
  add column family_ok_at timestamptz;

alter table public.elders
  add constraint elders_family_title_len check (
    family_title is null or char_length(btrim(family_title)) between 1 and 10
  );

-- 2) 동의 시각은 로그인한 발신인이 넣거나 고칠 수 없다 (어르신 기기 함수만, D13 몰래 알리지 않기)
create function public.elders_family_ok_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      new.family_ok_at := null;
    elsif new.family_ok_at is distinct from old.family_ok_at then
      new.family_ok_at := old.family_ok_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger elders_family_ok_guard
  before insert or update on public.elders
  for each row execute function public.elders_family_ok_guard();

-- 3) 어르신 화면: 돌려주는 칸이 늘어서 지우고 다시 만든다
drop function public.elder_me(text);

create function public.elder_me(p_token_hash text)
returns table(
  call_name text,
  status text,
  sender_label text,
  family boolean,
  family_ok boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device_id uuid;
  v_month date := public.kst_month_start();
begin
  select f.device_id into v_device_id from public.elder_device_for(p_token_hash) f;
  if v_device_id is null then
    return;
  end if;

  update public.elder_devices set last_seen_at = now() where id = v_device_id;

  return query
    select
      e.call_name,
      -- 지난달에 '이번 달만' 쉬셨으면 이번 달은 진행 중
      case
        when e.status = 'paused_month' and (e.paused_month is null or e.paused_month < v_month)
          then 'active'
        else e.status
      end,
      e.sender_label,
      e.family,
      e.family_ok_at is not null
    from public.elder_devices d
    join public.elders e on e.id = d.elder_id
    where d.id = v_device_id;
end;
$$;

revoke execute on function public.elder_me(text) from public;
grant execute on function public.elder_me(text) to anon, authenticated;

-- 4) 어르신이 "같이 봐요"에 [괜찮아요]. 'ok' / 'not_connected'
create function public.elder_family_ok(p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_elder_id uuid;
begin
  select f.elder_id into v_elder_id from public.elder_device_for(p_token_hash) f;
  if v_elder_id is null then
    return 'not_connected';
  end if;

  update public.elders
    set family_ok_at = coalesce(family_ok_at, now())
    where id = v_elder_id and family;
  return 'ok';
end;
$$;

revoke execute on function public.elder_family_ok(text) from public;
grant execute on function public.elder_family_ok(text) to anon, authenticated;
