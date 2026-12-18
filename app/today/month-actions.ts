"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid, requireUser, withCode } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/form";
import { MONTH_END_PICK_FAILED } from "@/lib/messages";

// S20: 발신인이 전화로 여쭌 뒤 어느 항목인지 고른다 (occurrenceId), 아니었으면 null.
// 고른 회차는 '미납 확인'이 되고, 어르신이 '나갔어요'라 하셨던 회차면 ★★ (DB 함수 sender_month_pick).
export async function pickMonthItem(
  checkId: string,
  occurrenceId: string | null,
): Promise<ActionState> {
  const access = await requireUser({ value: checkId, badMessage: MONTH_END_PICK_FAILED });
  if (!access.ok) return { status: "error", message: access.message };
  if (occurrenceId !== null && !isUuid(occurrenceId)) {
    return { status: "error", message: MONTH_END_PICK_FAILED };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sender_month_pick", {
    p_check_id: checkId,
    p_occurrence_id: occurrenceId,
  });
  if (error) return { status: "error", message: withCode(MONTH_END_PICK_FAILED, error) };
  if (data !== "ok") return { status: "error", message: MONTH_END_PICK_FAILED };
  refresh();
  return { status: "saved" };
}
