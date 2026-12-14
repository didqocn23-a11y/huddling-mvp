"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser, withCode } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/form";
import { ANSWER_BUTTONS, REASON_BUTTONS, RECORD_NOTE_MAX } from "@/lib/messages";

export type RecordState = ActionState;

const RESULT_MESSAGES: Record<string, string> = {
  not_logged_in: "다시 로그인해 주세요.",
  not_found: "이 회차를 찾을 수 없어요. 새로고침해 주세요.",
  bad: "고른 답이 맞지 않아요. 다시 골라 주세요.",
};

// 발신인이 어르신 답을 대신 기록하거나 고친다 (S13).
// 처음 답은 지우지 않고 새 답을 더한다. 화면에는 가장 나중 답만 보인다 (12/14 사용자 결정).
export async function recordAnswer(
  occurrenceId: string,
  _prev: RecordState,
  formData: FormData,
): Promise<RecordState> {
  const access = await requireUser({
    value: occurrenceId,
    badMessage: RESULT_MESSAGES.not_found,
  });
  if (!access.ok) return { status: "error", message: access.message };

  const kind = String(formData.get("kind") ?? "");
  const rawReason = String(formData.get("reason") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  const elderInitiated = formData.get("elder_initiated") === "on";

  if (!ANSWER_BUTTONS.some((b) => b.kind === kind)) {
    return { status: "error", message: "어르신 답을 골라 주세요." };
  }
  // '나갔어요'에는 까닭이 없다
  const reason =
    kind !== "paid" && REASON_BUTTONS.some((r) => r.reason === rawReason) ? rawReason : null;
  if (note.length > RECORD_NOTE_MAX) {
    return { status: "error", message: `메모는 ${RECORD_NOTE_MAX}자까지 쓸 수 있어요.` };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sender_record", {
    p_occurrence_id: occurrenceId,
    p_kind: kind,
    p_reason: reason,
    p_note: note || null,
    p_elder_initiated: elderInitiated,
  });
  if (error) {
    return {
      status: "error",
      message: withCode("기록하지 못했어요. 잠시 뒤에 다시 시도해 주세요.", error),
    };
  }
  if (data !== "ok") {
    return { status: "error", message: RESULT_MESSAGES[String(data)] ?? "다시 시도해 주세요." };
  }

  refresh();
  return { status: "saved" };
}
