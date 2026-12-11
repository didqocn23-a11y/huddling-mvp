"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  currentDeviceHash,
  deviceCookieOptions,
  ELDER_DEVICE_COOKIE,
  hashDeviceToken,
  newDeviceToken,
} from "@/lib/elder-device";

export type ConnectState =
  | { status: "idle" }
  | { status: "error"; message: string };

const MESSAGES: Record<string, string> = {
  wrong: "코드가 맞지 않아요. 다시 넣어 주세요.",
  expired: "코드 시간이 지났어요. 새 코드를 받아 주세요.",
  busy: "잠시 뒤에 다시 넣어 주세요.",
};

// 어르신이 연결 코드 6자리를 넣으면 이 기기를 그분 것으로 연결한다 (로그인 없음).
export async function connectWithCode(
  _prev: ConnectState,
  formData: FormData,
): Promise<ConnectState> {
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) {
    return { status: "error", message: "숫자 6자리를 넣어 주세요." };
  }

  const token = newDeviceToken();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("connect_elder", {
    p_code: code,
    p_token_hash: hashDeviceToken(token),
  });

  if (error) {
    return {
      status: "error",
      message: `연결하지 못했어요. 잠시 뒤에 다시 해 주세요. (오류 코드: ${error.code ?? "없음"})`,
    };
  }
  if (data !== "ok") {
    return { status: "error", message: MESSAGES[String(data)] ?? MESSAGES.wrong };
  }

  (await cookies()).set(ELDER_DEVICE_COOKIE, token, deviceCookieOptions());
  redirect("/a?connected=1");
}

export type SavePushResult = "ok" | "not_connected" | "error";

// 어르신이 "알림 받기"를 허용하면, 그 휴대폰으로 알림을 보낼 주소(구독)를 저장한다 (S10).
// 기기 열쇠가 맞는 연결된 기기일 때만 DB 함수가 저장한다.
export async function savePushSubscription(sub: {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
}): Promise<SavePushResult> {
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh : "";
  const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth : "";
  if (!endpoint.startsWith("https://") || endpoint.length > 1000 || !p256dh || !auth) {
    return "error";
  }

  const deviceHash = await currentDeviceHash();
  if (!deviceHash) return "not_connected";

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("elder_save_push", {
    p_token_hash: deviceHash,
    p_endpoint: endpoint,
    p_p256dh: p256dh,
    p_auth: auth,
  });
  if (error) return "error";
  if (data === "ok") return "ok";
  if (data === "not_connected") return "not_connected";
  return "error";
}
