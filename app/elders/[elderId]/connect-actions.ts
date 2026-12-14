"use server";

import { ELDER_NOT_VISIBLE } from "@/lib/messages";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser, updateOwned, withCode } from "@/lib/action-helpers";
import { pushConfigured, sendToSubscriptions } from "@/lib/push";

export type ConnectCodeState =
  | { status: "idle" }
  | { status: "error"; message: string };

// 연결 코드 6자리를 새로 만든다. 그 어르신의 이전 코드는 더 못 쓴다 (DB 함수가 처리).
export async function createConnectCode(elderId: string): Promise<ConnectCodeState> {
  const access = await requireUser({ value: elderId, badMessage: ELDER_NOT_VISIBLE });
  if (!access.ok) return { status: "error", message: access.message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_connect_code", { p_elder_id: elderId });
  if (error) {
    return {
      status: "error",
      message: withCode("코드를 만들지 못했어요.", error),
    };
  }

  refresh();
  return { status: "idle" };
}

// 기기 연결을 끊는다. 끊긴 기기는 어르신 화면에서 다시 코드를 넣어야 한다.
export async function revokeDevice(deviceId: string): Promise<ConnectCodeState> {
  const access = await requireUser({ value: deviceId, badMessage: "볼 수 없는 기기예요." });
  if (!access.ok) return { status: "error", message: access.message };

  const { updated, error } = await updateOwned(
    "elder_devices",
    deviceId,
    { revoked_at: new Date().toISOString() },
    "revoked_at",
  );
  if (!updated) {
    return {
      status: "error",
      message: error
        ? withCode("끊지 못했어요.", error)
        : "이미 끊겼거나 볼 수 없는 기기예요.",
    };
  }

  refresh();
  return { status: "idle" };
}

export type TestPushState =
  | { status: "idle" }
  | { status: "sent" }
  | { status: "error"; message: string };

const TEST_PUSH_BODY = "시험 알림이에요. 이 알림이 보이면 잘 된 거예요.";

// 그 휴대폰으로 시험 알림을 보낸다 (S10). 닿지 않으면 그 구독을 '닿지 않음'으로 표시한다.
export async function sendTestPush(deviceId: string): Promise<TestPushState> {
  const access = await requireUser({ value: deviceId, badMessage: "볼 수 없는 기기예요." });
  if (!access.ok) return { status: "error", message: access.message };
  if (!pushConfigured()) {
    return { status: "error", message: withCode("알림 열쇠가 아직 설정되지 않았어요.", { code: "no_key" }) };
  }

  // 내 어르신의 연결된 기기 구독만 보인다 (RLS). 끊긴 기기에는 보내지 않는다.
  const supabase = await createClient();
  const { data: device } = await supabase
    .from("elder_devices")
    .select("id")
    .eq("id", deviceId)
    .is("revoked_at", null)
    .maybeSingle();
  if (!device) return { status: "error", message: "이미 끊겼거나 볼 수 없는 기기예요." };

  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("device_id", deviceId)
    .is("failed_at", null);
  if (error) {
    return { status: "error", message: withCode("알림 정보를 불러오지 못했어요.", error) };
  }
  if (!subs || subs.length === 0) {
    return { status: "error", message: "이 휴대폰은 알림이 꺼져 있어요." };
  }

  const result = await sendToSubscriptions(supabase, subs, TEST_PUSH_BODY);

  refresh();
  if (result.anySent) return { status: "sent" };
  if (result.allGone) {
    return {
      status: "error",
      message: "알림이 닿지 않았어요. 어르신 휴대폰에서 알림을 다시 켜 주세요.",
    };
  }
  return {
    status: "error",
    message: withCode("보내지 못했어요. 잠시 뒤에 다시 해 주세요.", {
      code: result.errorCode ?? undefined,
    }),
  };
}
