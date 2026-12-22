-- S22. 실험이 끝나거나 어르신이 원하시면 발신인이 그분 기록을 전부 지운다 (D15, 12/22 사용자 "추천으로 해")
-- 만드는 것:
--   deletions : 지운 날과 이름 없는 지표 숫자만 (누구였는지 알 수 있는 값은 넣지 않는다)
--   sender_delete_elder(어르신, 숫자) : 내 어르신일 때만 지운다. elders 한 줄을 지우면
--     기기·알림 주소·항목·지정인·회차·문자·답·도움 요청·마지막 날 물음·멈춤 기록이 함께 지워진다 (on delete cascade).
-- 발신인이 elders를 직접 지우는 권한은 주지 않는다 (이 함수로만).

create table public.deletions (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users (id) on delete cascade,
  deleted_on date not null default ((now() at time zone 'Asia/Seoul')::date),
  snapshot jsonb not null default '{}'::jsonb   -- 기간마다 그분 숫자 (lib/metrics.ts ElderSnapshot)
    check (jsonb_typeof(snapshot) = 'object' and length(snapshot::text) <= 4000)
);

create index deletions_operator_id_idx on public.deletions (operator_id);

alter table public.deletions enable row level security;

create policy "발신인은 자기가 지운 기록의 숫자만 본다"
  on public.deletions for select to authenticated
  using (operator_id = (select auth.uid()));

revoke all on public.deletions from anon;
revoke insert, update, delete on public.deletions from authenticated;

-- 어르신을 직접 지우는 길은 막아 둔다 (지금도 지우기 규칙이 없어 막혀 있지만, 권한도 닫는다)
revoke delete on public.elders from anon, authenticated;

-- 돌려주는 값: 'ok' 지움 / 'not_found' 내 어르신이 아님(또는 이미 지움) / 'bad' 숫자 모양이 이상함
create function public.sender_delete_elder(p_elder_id uuid, p_snapshot jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return 'not_found';
  end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' or length(p_snapshot::text) > 4000 then
    return 'bad';
  end if;

  perform 1 from public.elders e where e.id = p_elder_id and e.operator_id = v_uid for update;
  if not found then
    return 'not_found';
  end if;

  insert into public.deletions (operator_id, snapshot) values (v_uid, p_snapshot);
  delete from public.elders where id = p_elder_id and operator_id = v_uid;
  return 'ok';
end;
$$;

revoke execute on function public.sender_delete_elder(uuid, jsonb) from public, anon;
grant execute on function public.sender_delete_elder(uuid, jsonb) to authenticated;
