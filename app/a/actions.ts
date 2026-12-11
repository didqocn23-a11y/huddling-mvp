"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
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
