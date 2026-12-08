-- S4 고침: 지정인 넣기가 42P17(권한 규칙이 끝없이 반복됨) 오류로 막히던 문제
-- 원인: 넣기 규칙 안에서 지정인 수를 세려고 guardians 표를 다시 읽어서,
--       표의 권한 규칙이 자기 자신을 다시 부르게 됐다.
-- 고침: 권한 규칙을 거치지 않고 세는 함수(security definer)를 만들고 넣기 규칙을 다시 만든다.
--       2명 제한과 "내 어르신에게만" 규칙은 그대로다.

-- 1) 내 어르신 한 분의 지정인 수 (로그인한 운영자 자기 줄만 센다)
create function public.guardian_count(p_elder_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.guardians
  where elder_id = p_elder_id
    and operator_id = (select auth.uid());
$$;

revoke execute on function public.guardian_count(uuid) from public, anon;
grant execute on function public.guardian_count(uuid) to authenticated;

-- 2) 넣기 규칙 다시 만들기
drop policy "운영자는 자기 어르신에게 지정인을 2명까지 넣는다" on public.guardians;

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
    and (select public.guardian_count(elder_id)) < 2
  );
