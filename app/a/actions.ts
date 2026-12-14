"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isUuid, withCode } from "@/lib/form";
import {
  ANSWER_BUTTONS,
  REASON_BUTTONS,
  type AnswerKind,
  type ReasonCode,
} from "@/lib/messages";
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

export type AnswerResult =
  | { status: "ok" }
  | { status: "error"; message: string };

const ANSWER_MESSAGES: Record<string, string> = {
  not_connected: "연결이 끊겼어요. 통장안부를 함께 챙겨 드리는 분께 도움을 청해 주세요.",
  not_found: "이 물음은 지금 답할 수 없어요.",
  already: "이미 답해 주셨어요. 고맙습니다.",
};

// 어르신이 물음에 답하신다 (S12). 기기 열쇠가 맞는 자기 회차에만 DB 함수가 받는다.
// 한 번 답하면 어르신 화면에서는 바꾸지 않는다. 잘못 누르셨으면 발신인이 고친다 (12/14 사용자 결정).
export async function answerQuestion(
  occurrenceId: string,
  kind: AnswerKind,
  reason: ReasonCode | null,
): Promise<AnswerResult> {
  if (
    !isUuid(occurrenceId) ||
    !ANSWER_BUTTONS.some((b) => b.kind === kind) ||
    (reason !== null && (kind === "paid" || !REASON_BUTTONS.some((r) => r.reason === reason)))
  ) {
    return { status: "error", message: "다시 눌러 주세요." };
  }

  const deviceHash = await currentDeviceHash();
  if (!deviceHash) return { status: "error", message: ANSWER_MESSAGES.not_connected };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("elder_answer", {
    p_token_hash: deviceHash,
    p_occurrence_id: occurrenceId,
    p_kind: kind,
    p_reason: reason,
  });
  if (error) {
    return { status: "error", message: withCode("잠시 뒤에 다시 눌러 주세요.", error) };
  }
  if (data === "ok") return { status: "ok" };
  return {
    status: "error",
    message: ANSWER_MESSAGES[String(data)] ?? "다시 눌러 주세요.",
  };
}

export type StopResult = { status: "ok" } | { status: "error"; message: string };

// 어르신이 "이제 그만 받을래요" → 이번 달만 / 아예 (S14, decisions D12). 다시 시작은 발신인만.
export async function stopAlerts(mode: "month" | "all"): Promise<StopResult> {
  if (mode !== "month" && mode !== "all") {
    return { status: "error", message: "다시 눌러 주세요." };
  }
  const deviceHash = await currentDeviceHash();
  if (!deviceHash) {
    return { status: "error", message: "이 휴대폰이 연결되어 있지 않아요." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("elder_stop", {
    p_token_hash: deviceHash,
    p_mode: mode,
  });
  if (error) {
    return { status: "error", message: withCode("잠시 뒤에 다시 눌러 주세요.", error) };
  }
  if (data === "ok") return { status: "ok" };
  return {
    status: "error",
    message: data === "not_connected" ? "이 휴대폰이 연결되어 있지 않아요." : "다시 눌러 주세요.",
  };
}

// 어르신이 "도와주세요"를 누르신다 (S15, decisions D13). 발신인 '지금 할 일' 맨 위에 빨갛게 뜬다.
export async function askHelp(): Promise<StopResult> {
  const deviceHash = await currentDeviceHash();
  if (!deviceHash) {
    return { status: "error", message: "이 휴대폰이 연결되어 있지 않아요." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("elder_help", { p_token_hash: deviceHash });
  if (error) {
    return { status: "error", message: withCode("잠시 뒤에 다시 눌러 주세요.", error) };
  }
  if (data === "ok") return { status: "ok" };
  return { status: "error", message: "이 휴대폰이 연결되어 있지 않아요." };
}
