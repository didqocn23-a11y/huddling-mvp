import "server-only";
import { createAdminClient } from "./supabase/admin";
import { senderHelpPush } from "./messages";
import { pushConfigured, sendToSubscriptions } from "./push";
import { one } from "./form";

// '도와주세요'가 오면 발신인 휴대폰으로 알림 (B 묶음).
// 어르신 화면은 로그인이 없어서 발신인 알림 주소를 볼 수 없다. 그래서 서버 전용 열쇠로 찾는다.
// 서버 전용 열쇠는 여기와 10분 주소(S11)에서만 쓴다. 알림 글에 링크·금액 없음.
// 돌려주는 값: 알림이 한 곳이라도 나갔는가. 어르신께 "알렸어요"라고 할지 여기서 정해진다 (12/29).
export async function notifySenderOfHelp(deviceHash: string): Promise<boolean> {
  if (!pushConfigured()) return false;
  const db = createAdminClient();

  const { data: device } = await db
    .from("elder_devices")
    .select("operator_id, elders(call_name)")
    .eq("token_hash", deviceHash)
    .is("revoked_at", null)
    .maybeSingle();
  if (!device) return false;

  // 정지된 발신인은 '오늘' 화면을 볼 수 없다 (S23). 알렸다고 하면 거짓 안심이 된다
  const { data: status } = await db
    .from("operator_status")
    .select("suspended_at")
    .eq("operator_id", device.operator_id)
    .maybeSingle();
  if (status?.suspended_at) return false;

  const { data: subs } = await db
    .from("sender_push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("operator_id", device.operator_id)
    .is("failed_at", null);
  if (!subs || subs.length === 0) return false;

  const elder = one(device.elders as { call_name: string } | { call_name: string }[] | null);
  const { anySent } = await sendToSubscriptions(
    db,
    subs,
    senderHelpPush(elder?.call_name ?? "어르신"),
    "sender_push_subscriptions",
  );
  return anySent;
}
