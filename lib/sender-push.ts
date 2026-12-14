import "server-only";
import { createAdminClient } from "./supabase/admin";
import { senderHelpPush } from "./messages";
import { pushConfigured, sendToSubscriptions } from "./push";
import { one } from "./form";

// '도와주세요'가 오면 발신인 휴대폰으로 알림 (B 묶음).
// 어르신 화면은 로그인이 없어서 발신인 알림 주소를 볼 수 없다. 그래서 서버 전용 열쇠로 찾는다.
// 서버 전용 열쇠는 여기와 10분 주소(S11)에서만 쓴다. 알림 글에 링크·금액 없음.
export async function notifySenderOfHelp(deviceHash: string) {
  if (!pushConfigured()) return;
  const db = createAdminClient();

  const { data: device } = await db
    .from("elder_devices")
    .select("operator_id, elders(call_name)")
    .eq("token_hash", deviceHash)
    .is("revoked_at", null)
    .maybeSingle();
  if (!device) return;

  const { data: subs } = await db
    .from("sender_push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("operator_id", device.operator_id)
    .is("failed_at", null);
  if (!subs || subs.length === 0) return;

  const elder = one(device.elders as { call_name: string } | { call_name: string }[] | null);
  await sendToSubscriptions(
    db,
    subs,
    senderHelpPush(elder?.call_name ?? "어르신"),
    "sender_push_subscriptions",
  );
}
