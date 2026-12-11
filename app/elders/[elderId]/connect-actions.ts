"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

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
