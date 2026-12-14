-- S13. 발신인이 답 현황을 보고, 웹앱이 어려운 분의 답은 손으로 기록한다 (decisions D9·D24)
-- 만드는 것: replies.note(메모), 발신인 대신 기록 DB 함수 sender_record
-- 12/14 사용자 결정:
--   - 메모는 100자까지 (D9 "그분 말을 짧게 적음"). 금액·계좌는 적지 않도록 화면에서 안내한다 (D6).
--   - 어르신 답을 고칠 때 처음 답은 남겨 두고 새 답을 더한다. 화면에는 가장 나중 답만 보인다.

-- 1) 메모 (발신인 손 기록에만)
alter table public.replies
  add column note text
    check (note is null or char_length(note) between 1 and 100),
  add constraint replies_note_only_from_sender check (note is null or source = 'sender');

-- 2) 발신인이 대신 기록하거나 고친다. 'ok' / 'not_logged_in' / 'not_found' / 'bad'
--    답 기록과 회차 상태 바꾸기를 한 번에 한다 (둘 중 하나만 되는 일이 없게).
--    표에 직접 쓰는 권한은 계속 닫아 둔다 (S12).
create function public.sender_record(
  p_occurrence_id uuid,
  p_kind text,
  p_reason text,
  p_note text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_elder_id uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null then
    return 'not_logged_in';
  end if;
  if p_kind is null or p_kind not in ('paid', 'unpaid', 'unknown') then
    return 'bad';
  end if;
  if p_reason is not null
     and (p_kind = 'paid' or p_reason not in ('balance', 'card_changed', 'busy', 'forgot', 'other')) then
    return 'bad';
  end if;
  if v_note is not null and char_length(v_note) > 100 then
    return 'bad';
  end if;

  -- 내 회차만 (RLS를 건너뛰는 함수라 주인을 직접 확인한다)
  select o.elder_id into v_elder_id
  from public.occurrences o
  where o.id = p_occurrence_id and o.operator_id = v_uid
  for update of o;

  if v_elder_id is null then
    return 'not_found';
  end if;

  insert into public.replies (operator_id, elder_id, occurrence_id, kind, reason, source, note)
  values (v_uid, v_elder_id, p_occurrence_id, p_kind, p_reason, 'sender', v_note);

  update public.occurrences
  set state = case when p_kind = 'paid' then 'paid' else 'unpaid' end,
      closed_at = case when p_kind = 'paid' then now() else null end
  where id = p_occurrence_id;

  return 'ok';
end;
$$;

revoke execute on function public.sender_record(uuid, text, text, text) from public, anon;
grant execute on function public.sender_record(uuid, text, text, text) to authenticated;
