-- S17 미납 7일째 지정인 문자 (12/15)
-- 문자는 발신인 휴대폰으로 보내고 '보냄'만 기록한다 (D22). 기록은 messages(kind = 'guardian_unpaid',
-- channel = 'sender_phone', guardian_id) + message_occurrences(어느 회차 일인지). 표·권한은 그대로 쓴다.
-- 바꾸는 것: elder_notices가 '무슨 일로' 연락드렸는지도 돌려준다 (12/15 사용자·UX 검토, 가이드라인 2-9·D13).
--   d0        — 그 일의 나가는 날 (도와주세요 연락이면 null)
--   item_name — 항목 이름. 어르신이 항목 이름을 빼 달라고 하셨으면 null (hide_item_name)
-- 돌려주는 모양이 바뀌어 지우고 다시 만든다. 권한은 전과 같게.

drop function public.elder_notices(text);

create function public.elder_notices(p_token_hash text)
returns table (guardian_name text, kind text, send_date date, d0 date, item_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_elder_id uuid;
  v_today date := public.kst_today();
begin
  select f.elder_id into v_elder_id from public.elder_device_for(p_token_hash) f;
  if v_elder_id is null then
    return;
  end if;

  return query
    select distinct
      g.call_name,
      m.kind,
      m.send_date,
      o.d0,
      case when e.hide_item_name then null else i.name end
    from public.messages m
    join public.guardians g on g.id = m.guardian_id
    join public.elders e on e.id = m.elder_id
    left join public.message_occurrences mo on mo.message_id = m.id
    left join public.occurrences o on o.id = mo.occurrence_id
    left join public.items i on i.id = o.item_id
    where m.elder_id = v_elder_id
      and m.status = 'sent'
      and m.send_date between v_today - 7 and v_today
    order by m.send_date desc;
end;
$$;

revoke execute on function public.elder_notices(text) from public;
grant execute on function public.elder_notices(text) to anon, authenticated;
