-- 자주 찾는 연결에 색인(검색용 목차)을 단다 (12/24 Supabase 성능 점검). 데이터는 바뀌지 않는다.
-- 지정인 빼기(문자 기록 함께 지움), 회차의 답·되돌림, 마지막 날 물음, 권한 확인(operator_id)이 빨라진다.
create index if not exists message_occurrences_occurrence_id_idx on public.message_occurrences (occurrence_id);
create index if not exists messages_guardian_id_idx on public.messages (guardian_id);
create index if not exists reply_undos_occurrence_id_idx on public.reply_undos (occurrence_id);
create index if not exists month_checks_occurrence_id_idx on public.month_checks (occurrence_id);
create index if not exists occurrences_operator_id_idx on public.occurrences (operator_id);
create index if not exists replies_operator_id_idx on public.replies (operator_id);
