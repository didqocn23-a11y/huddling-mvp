-- 어르신 답 버튼 묶음 + 이번 달 요약 (12/15, 가이드라인 G1·D34)
-- 만드는 것:
--   1) reply_undos — 어르신이 '잘못 눌렀어요'로 되돌린 답을 지우지 않고 옮겨 둔다 (몇 번 되돌렸는지 센다)
--   2) elder_undo — 어르신 기기에서 방금 한 답을 되돌린다.
--      시간 제한은 없다 (가이드라인 2-4). 대신 발신인이 그 답으로 움직였으면 되돌리지 않는다:
--        · 그 뒤에 발신인이 대신 기록했거나 (가장 마지막 답이 어르신 것이 아님)
--        · 그 답 뒤에 이 회차로 지정인 문자를 보냈으면
--      답할 수 있는 날수(14일)가 지난 물음도 되돌리지 않는다 (되돌려도 다시 답하실 수 없으니).
--   3) elder_month — 어르신 기기가 '이번 달 요약'에 쓸 것을 읽는다 (D34):
--      켜져 있는 항목(이름·종류·나가는 날), 공휴일, 이번 달 회차와 아직 끝나지 않은 지난 회차, 각 회차의 마지막 답.
--      금액·계좌는 원래 받지 않으니 여기에도 없다. 은행 이름도 넣지 않는다 (요약에 쓰지 않음).
-- replies를 읽는 다른 곳(발신인 화면, elder_today, elder_answer)은 바꾸지 않는다:
-- 되돌린 답은 replies에서 빠지므로 원래 없던 답처럼 보인다.

-- 1) 되돌린 답
create table public.reply_undos (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users (id) on delete cascade,
  elder_id uuid not null references public.elders (id) on delete cascade,
  occurrence_id uuid not null references public.occurrences (id) on delete cascade,
  kind text not null,
  reason text,
  recorded_at timestamptz not null,   -- 원래 답한 때
  undone_at timestamptz not null default now()
);

create index reply_undos_elder_id_idx on public.reply_undos (elder_id);

alter table public.reply_undos enable row level security;

create policy "발신인은 자기 어르신이 되돌린 답만 본다"
  on public.reply_undos for select to authenticated
  using (operator_id = (select auth.uid()));

revoke insert, update, delete on public.reply_undos from anon, authenticated;

-- 2) 되돌리기
create function public.elder_undo(p_token_hash text, p_occurrence_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_device record;
  v_state text;
  v_last_asked timestamptz;
  v_reply record;
  v_prev record;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return 'not_connected';
  end if;

  select o.state into v_state
  from public.occurrences o
  where o.id = p_occurrence_id and o.elder_id = v_device.elder_id
  for update of o;
  if v_state is null then
    return 'not_found';
  end if;

  -- 아직 답할 수 있는 물음이어야 한다 (elder_answer와 같은 조건)
  select max(coalesce(m.sent_at, m.created_at)) into v_last_asked
  from public.message_occurrences mo
  join public.messages m on m.id = mo.message_id
  where mo.occurrence_id = p_occurrence_id
    and m.elder_id = v_device.elder_id
    and m.guardian_id is null
    and m.kind in ('ask_d1', 'ask_d3')
    and m.status = 'sent'
    and m.send_date between v_today - public.elder_answer_days() and v_today;
  if v_last_asked is null then
    return 'not_allowed';
  end if;

  -- 가장 마지막 답이 어르신 것이어야 한다 (발신인이 그 뒤에 대신 기록했으면 안 됨)
  select r.* into v_reply
  from public.replies r
  where r.occurrence_id = p_occurrence_id
  order by r.recorded_at desc, r.id desc
  limit 1;
  if v_reply.id is null or v_reply.source <> 'elder' then
    return 'not_allowed';
  end if;

  -- 그 답 뒤에 이 회차로 지정인 문자를 보냈으면 안 됨
  if exists (
    select 1
    from public.message_occurrences mo
    join public.messages m on m.id = mo.message_id
    where mo.occurrence_id = p_occurrence_id
      and m.guardian_id is not null
      and m.status = 'sent'
      and coalesce(m.sent_at, m.created_at) > v_reply.recorded_at
  ) then
    return 'not_allowed';
  end if;

  insert into public.reply_undos (operator_id, elder_id, occurrence_id, kind, reason, recorded_at)
  values (v_reply.operator_id, v_reply.elder_id, v_reply.occurrence_id, v_reply.kind, v_reply.reason, v_reply.recorded_at);
  delete from public.replies where id = v_reply.id;

  -- 회차 상태를 그 전 답으로 되돌린다. 전 답이 없으면 '확인 전'.
  select r.kind, r.recorded_at into v_prev
  from public.replies r
  where r.occurrence_id = p_occurrence_id
  order by r.recorded_at desc, r.id desc
  limit 1;

  update public.occurrences
  set state = case
        when v_prev.kind is null then 'pending'
        when v_prev.kind = 'paid' then 'paid'
        else 'unpaid'
      end,
      closed_at = case when v_prev.kind = 'paid' then v_prev.recorded_at else null end
  where id = p_occurrence_id;

  update public.elder_devices set last_seen_at = now() where id = v_device.device_id;
  return 'ok';
end;
$$;

revoke execute on function public.elder_undo(text, uuid) from public;
grant execute on function public.elder_undo(text, uuid) to anon, authenticated;

-- 3) 이번 달 요약에 쓸 것 (한 덩어리 JSON)
create function public.elder_month(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_device record;
  v_month date := date_trunc('month', (now() at time zone 'Asia/Seoul'))::date;
begin
  select * into v_device from public.elder_device_for(p_token_hash);
  if v_device.device_id is null then
    return null;
  end if;

  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'name', i.name, 'kind', i.kind,
        'repeat', i.repeat, 'due_day', i.due_day, 'due_month', i.due_month
      ) order by i.due_day, i.name)
      from public.items i
      where i.elder_id = v_device.elder_id and i.active
    ), '[]'::jsonb),
    'holidays', coalesce((
      select jsonb_agg(h.date order by h.date)
      from public.holidays h
      where (h.operator_id is null or h.operator_id = v_device.operator_id)
        and h.date between v_month - 31 and v_month + 400
    ), '[]'::jsonb),
    'occurrences', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_id', o.item_id, 'name', i.name, 'due_date', o.due_date, 'd0', o.d0, 'state', o.state,
        'reply_kind', lr.kind, 'reply_source', lr.source
      ) order by o.d0, i.name)
      from public.occurrences o
      join public.items i on i.id = o.item_id
      left join lateral (
        select r.kind, r.source from public.replies r
        where r.occurrence_id = o.id
        order by r.recorded_at desc, r.id desc
        limit 1
      ) lr on true
      where o.elder_id = v_device.elder_id
        and i.active
        and (o.due_date >= v_month or o.state in ('pending', 'unpaid', 'no_answer'))
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.elder_month(text) from public;
grant execute on function public.elder_month(text) to anon, authenticated;
