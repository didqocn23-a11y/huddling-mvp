"use server";

import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/action-helpers";
import { todayKst } from "@/lib/dates";
import {
  computeMetrics,
  PERIODS,
  snapshotOf,
  type ElderSnapshot,
  type PeriodKey,
} from "@/lib/metrics";
import { loadMetricsInput } from "@/lib/metrics-load";
import { DELETE_FAILED, DELETE_NAME_MISMATCH, ELDER_NOT_VISIBLE } from "@/lib/messages";
import { withCode } from "@/lib/form";

export type DeleteElderState = { status: "deleted" } | { status: "error"; message: string };

// 띄어쓰기와 끝의 '님'은 따지지 않는다 (12/22 UX 검토)
function normalizeName(name: string) {
  return name.replace(/\s+/g, "").replace(/님$/, "");
}

// 어르신 기록을 전부 지운다 (S22, D15). 되돌릴 수 없다.
// 지우기 전에 기간마다 그분 지표 숫자만 이름 없이 남긴다 (12/22 사용자 "추천으로 해").
export async function deleteElder(elderId: string, typedName: string): Promise<DeleteElderState> {
  const access = await requireUser({ value: elderId, badMessage: ELDER_NOT_VISIBLE });
  if (!access.ok) return { status: "error", message: access.message };

  const supabase = await createClient();
  const { data: elder, error } = await supabase
    .from("elders")
    .select("id, call_name")
    .eq("id", elderId)
    .maybeSingle();
  if (error) return { status: "error", message: withCode(DELETE_FAILED, error) };
  if (!elder) return { status: "error", message: ELDER_NOT_VISIBLE };
  if (normalizeName(typedName) !== normalizeName(elder.call_name)) {
    return { status: "error", message: DELETE_NAME_MISMATCH };
  }

  // 시작한 기간만 남긴다 (아직 안 온 실험 기간에는 숫자가 없다)
  const today = todayKst();
  const snapshot: Partial<Record<PeriodKey, ElderSnapshot>> = {};
  for (const key of Object.keys(PERIODS) as PeriodKey[]) {
    if (today < PERIODS[key].from) continue;
    const loaded = await loadMetricsInput(supabase, PERIODS[key], today, elderId);
    if (!loaded.input) return { status: "error", message: withCode(DELETE_FAILED, loaded.error) };
    snapshot[key] = snapshotOf(computeMetrics(loaded.input));
  }

  const { data, error: rpcError } = await supabase.rpc("sender_delete_elder", {
    p_elder_id: elderId,
    p_snapshot: snapshot,
  });
  if (rpcError) return { status: "error", message: withCode(DELETE_FAILED, rpcError) };
  if (data !== "ok") return { status: "error", message: ELDER_NOT_VISIBLE };

  return { status: "deleted" };
}
