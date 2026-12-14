import { ANSWER_BUTTONS, REASON_BUTTONS, type AnswerKind, type ReasonCode } from "./messages";

// 어르신 답과 까닭이 맞는 값인지 (어르신 버튼·발신인 대신 기록이 같이 쓴다, 12/15 중복 정리).
// 답이 틀리면 null. 까닭은 '아직 안 냈어요'·'모르겠어요'에만 붙고, 맞지 않으면 버린다(건너뛴 것과 같음).
// DB 함수(elder_answer·sender_record)도 같은 검사를 한 번 더 한다.
export function parseAnswer(
  kind: unknown,
  reason: unknown,
): { kind: AnswerKind; reason: ReasonCode | null } | null {
  const answer = ANSWER_BUTTONS.find((b) => b.kind === kind);
  if (!answer) return null;
  const why = REASON_BUTTONS.find((r) => r.reason === reason);
  return { kind: answer.kind, reason: answer.kind !== "paid" && why ? why.reason : null };
}
