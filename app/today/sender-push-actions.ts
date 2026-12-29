"use server";

import { createClient } from "@/lib/supabase/server";
import { refresh } from "next/cache";
import { requireUser } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/form";
import { SENDER_TEST_FAILED, SENDER_TEST_PUSH } from "@/lib/messages";
import { sendToSubscriptions } from "@/lib/push";

export type SaveSenderPushResult = "ok" | "login" | "error";

// 발신인이 '도와주세요' 알림을 이 휴대폰으로 받겠다고 하면, 알림 주소를 저장한다 (B 묶음).
// 자기 것만 넣고 고칠 수 있다 (DB 권한 RLS). 다시 켜면 '닿지 않음'을 지운다.
export async function saveSenderPush(sub: {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
}): Promise<SaveSenderPushResult> {
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh : "";
  const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth : "";
  if (!endpoint.startsWith("https://") || endpoint.length > 1000 || !p256dh || !auth) {
    return "error";
  }

  const access = await requireUser();
  if (!access.ok) return "login";

  const supabase = await createClient();
  const { error } = await supabase
    .from("sender_push_subscriptions")
    .upsert(
      { operator_id: access.user.id, endpoint, p256dh, auth, failed_at: null },
      { onConflict: "operator_id,endpoint" },
    );
  return error ? "error" : "ok";
}

// 발신인이 [시험 알림 받기]를 누르면 지금 보고 있는 기기로만 알림을 보낸다 (12/29).
// 내 알림 주소만 찾을 수 있다 (DB 권한 RLS). 닿지 않으면 그 주소는 '닿지 않음'이 된다.
export async function sendSenderTestPush(endpoint: string): Promise<ActionState> {
  const access = await requireUser();
  if (!access.ok) return { status: "error", message: access.message };

  const supabase = await createClient();
  const { data: subs } = await supabase
    .from("sender_push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("endpoint", String(endpoint))
    .is("failed_at", null);
  const { anySent, allGone } = await sendToSubscriptions(
    supabase,
    subs ?? [],
    SENDER_TEST_PUSH,
    "sender_push_subscriptions",
  );
  if (anySent) return { status: "saved" };
  if (allGone) refresh(); // '알림을 받을 휴대폰이 없어요'가 바로 보이게
  return { status: "error", message: SENDER_TEST_FAILED };
}
