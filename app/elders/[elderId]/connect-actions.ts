"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { pushConfigured, sendPush } from "@/lib/push";

export type ConnectCodeState =
  | { status: "idle" }
  | { status: "error"; message: string };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 연결 코드 6자리를 새로 만든다. 그 어르신의 이전 코드는 더 못 쓴다 (DB 함수가 처리).
export async function createConnectCode(elderId: string): Promise<ConnectCodeState> {
  // 서버 함수는 화면 밖에서도 불릴 수 있으니, 여기서도 로그인을 확인한다.
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "다시 로그인해 주세요." };
  if (!UUID_PATTERN.test(elderId)) {
    return { status: "error", message: "볼 수 없는 어르신이에요." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_connect_code", { p_elder_id: elderId });
  if (error) {
    return {
      status: "error",
      message: `코드를 만들지 못했어요. (오류 코드: ${error.code ?? "없음"})`,
    };
  }

  refresh();
  return { status: "idle" };
}

// 기기 연결을 끊는다. 끊긴 기기는 어르신 화면에서 다시 코드를 넣어야 한다.
export async function revokeDevice(deviceId: string): Promise<ConnectCodeState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "다시 로그인해 주세요." };
  if (!UUID_PATTERN.test(deviceId)) {
    return { status: "error", message: "볼 수 없는 기기예요." };
  }

  // 내 어르신 기기가 아니면 DB 권한(RLS) 때문에 바뀌는 줄이 없다.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("elder_devices")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", deviceId)
    .is("revoked_at", null)
    .select("id");
  if (error || !data || data.length === 0) {
    return {
      status: "error",
      message: error
        ? `끊지 못했어요. (오류 코드: ${error.code ?? "없음"})`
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
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "다시 로그인해 주세요." };
  if (!UUID_PATTERN.test(deviceId)) {
    return { status: "error", message: "볼 수 없는 기기예요." };
  }
  if (!pushConfigured()) {
    return { status: "error", message: "알림 열쇠가 아직 설정되지 않았어요. (오류 코드: no_key)" };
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
    return { status: "error", message: `알림 정보를 불러오지 못했어요. (오류 코드: ${error.code ?? "없음"})` };
  }
  if (!subs || subs.length === 0) {
    return { status: "error", message: "이 휴대폰은 알림이 꺼져 있어요." };
  }

  const results = await Promise.all(subs.map((sub) => sendPush(sub, TEST_PUSH_BODY)));
  const goneIds = subs.filter((_, i) => results[i].status === "gone").map((sub) => sub.id);
  if (goneIds.length > 0) {
    await supabase
      .from("push_subscriptions")
      .update({ failed_at: new Date().toISOString() })
      .in("id", goneIds);
  }

  refresh();
  if (results.some((r) => r.status === "sent")) return { status: "sent" };
  if (goneIds.length === subs.length) {
    return {
      status: "error",
      message: "알림이 닿지 않았어요. 어르신 휴대폰에서 알림을 다시 켜 주세요.",
    };
  }
  const failed = results.find((r) => r.status === "error");
  return {
    status: "error",
    message: `보내지 못했어요. 잠시 뒤에 다시 해 주세요. (오류 코드: ${failed && "code" in failed ? failed.code : "없음"})`,
  };
}
