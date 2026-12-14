"use server";

import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/action-helpers";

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
