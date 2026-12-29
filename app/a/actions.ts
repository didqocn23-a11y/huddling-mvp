"use server";

import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/form";
import { notifySenderOfHelp } from "@/lib/sender-push";
import {
  ANSWER_REFUSED,
  CONNECT_ERRORS,
  ELDER_NOT_CONNECTED,
  ELDER_PRESS_LATER,
  PRESS_AGAIN,
  undoNotAllowed,
  type AnswerKind,
  type ReasonCode,
} from "@/lib/messages";
import { parseAnswer } from "@/lib/answers";
import {
  currentDeviceHash,
  deviceCookieOptions,
  ELDER_DEVICE_COOKIE,
  hashDeviceToken,
  newDeviceToken,
} from "@/lib/elder-device";

export type ConnectState =
  | { status: "idle" }
  | { status: "error"; message: string; values?: { code?: string } };

// 어르신이 연결 코드 6자리를 넣으면 이 기기를 그분 것으로 연결한다 (로그인 없음).
export async function connectWithCode(
  _prev: ConnectState,
  formData: FormData,
): Promise<ConnectState> {
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) {
    return { status: "error", message: CONNECT_ERRORS.digits };
  }

  const token = newDeviceToken();
  // 틀린 횟수를 접속마다 따로 센다 (12/23 보안 검토). 주소는 바꾼 값(해시)만 넘기고 저장한다.
  // 휴대폰이 값을 속이지 못하게 서버 열쇠로만 부른다.
  const h = await headers();
  const ip =
    (h.get("x-forwarded-for") ?? "").split(",")[0].trim() ||
    h.get("x-real-ip") ||
    "unknown";
  // IPv6는 한 집(/64)이 주소를 마음대로 바꿀 수 있어 앞 네 칸으로 센다 (12/23 개발자 검토)
  const ipKey = ipv6Prefix(ip);
  const clientHash = createHash("sha256")
    .update(`connect:${ipKey}`)
    .digest("hex");
  let supabase;
  try {
    supabase = createAdminClient();
  } catch {
    return { status: "error", message: CONNECT_ERRORS.failed };
  }
  const { data, error } = await supabase.rpc("connect_elder", {
    p_code: code,
    p_token_hash: hashDeviceToken(token),
    p_client_hash: clientHash,
  });

  if (error) {
    return {
      status: "error",
      message: CONNECT_ERRORS.failed, // 오류 코드는 어르신께 보이지 않는다 (G6)
    };
  }
  if (data !== "ok") {
    return {
      status: "error",
      message: CONNECT_ERRORS[String(data)] ?? CONNECT_ERRORS.wrong,
    };
  }

  (await cookies()).set(ELDER_DEVICE_COOKIE, token, deviceCookieOptions());
  redirect("/a?connected=1");
}

export type SavePushResult = "ok" | "not_connected" | "error";

// 어르신 화면을 열었는데 알림을 받을 수 없으면 서버에 알린다 (G7).
// 발신인이 보내는 날 전에 '지금 할 일'에서 알게 된다. 어르신 화면은 그대로.
export async function reportPushOff(
  reason: "denied" | "unsupported",
): Promise<void> {
  if (reason !== "denied" && reason !== "unsupported") return;
  const deviceHash = await currentDeviceHash();
  if (!deviceHash) return;
  const supabase = await createClient();
  await supabase.rpc("elder_push_off", {
    p_token_hash: deviceHash,
    p_reason: reason,
  });
}

// 어르신이 "알림 받기"를 허용하면, 그 휴대폰으로 알림을 보낼 주소(구독)를 저장한다 (S10).
// 기기 열쇠가 맞는 연결된 기기일 때만 DB 함수가 저장한다.
export async function savePushSubscription(sub: {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
}): Promise<SavePushResult> {
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh : "";
  const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth : "";
  if (
    !endpoint.startsWith("https://") ||
    endpoint.length > 1000 ||
    !p256dh ||
    !auth
  ) {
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

export type StopResult = AnswerResult;

type RpcOutcome =
  | { status: "ok"; data: unknown; deviceHash: string }
  | { status: "error"; message: string };

// 어르신 기기용 DB 함수를 부르는 공통 앞머리 (B 묶음 중복 정리).
// 기기 열쇠가 없거나 DB가 'not_connected'라고 하면 notConnected 안내를 돌려준다.
async function callElderRpc(
  fn: string,
  args: Record<string, unknown>,
  notConnected = ELDER_NOT_CONNECTED,
): Promise<RpcOutcome> {
  const deviceHash = await currentDeviceHash();
  if (!deviceHash) return { status: "error", message: notConnected };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(fn, {
    p_token_hash: deviceHash,
    ...args,
  });
  // 오류 코드는 어르신께 보이지 않는다 (G6). 원인은 서버 기록에서 찾는다.
  if (error) {
    console.error(`elder rpc ${fn} failed`, error.code, error.message);
    return { status: "error", message: ELDER_PRESS_LATER };
  }
  if (data === "not_connected")
    return { status: "error", message: notConnected };
  return { status: "ok", data, deviceHash };
}

// 어르신이 물음에 답하신다 (S12). 기기 열쇠가 맞는 자기 회차에만 DB 함수가 받는다.
// 잘못 누르셨으면 '잘못 눌렀어요'로 되돌리신다 (undoAnswer, 가이드라인 2-4·G1).
export async function answerQuestion(
  occurrenceId: string,
  kind: AnswerKind,
  reason: ReasonCode | null,
): Promise<AnswerResult> {
  const answer = parseAnswer(kind, reason);
  if (!isUuid(occurrenceId) || !answer) {
    return { status: "error", message: PRESS_AGAIN };
  }

  const result = await callElderRpc(
    "elder_answer",
    {
      p_occurrence_id: occurrenceId,
      p_kind: answer.kind,
      p_reason: answer.reason,
    },
    ANSWER_REFUSED.not_connected,
  );
  if (result.status === "error") return result;
  if (result.data === "ok") return { status: "ok" };
  return {
    status: "error",
    message: ANSWER_REFUSED[String(result.data)] ?? PRESS_AGAIN,
  };
}

// 어르신이 '잘못 눌렀어요'를 누르신다 (G1). 시간 제한은 없다.
// 발신인이 그 답으로 이미 움직였으면(대신 기록, 지정인 문자) DB 함수가 'not_allowed'를 돌려준다.
export async function undoAnswer(occurrenceId: string): Promise<AnswerResult> {
  if (!isUuid(occurrenceId)) return { status: "error", message: PRESS_AGAIN };
  const result = await callElderRpc(
    "elder_undo",
    { p_occurrence_id: occurrenceId },
    ANSWER_REFUSED.not_connected,
  );
  if (result.status === "error") return result;
  if (result.data === "ok") return { status: "ok" };
  return { status: "error", message: await undoRefusedText() };
}

// 어르신이 "이제 그만 받을래요" → 이번 달만 / 아예 (S14, decisions D12). 다시 시작은 발신인만.
export async function stopAlerts(mode: "month" | "all"): Promise<StopResult> {
  if (mode !== "month" && mode !== "all") {
    return { status: "error", message: PRESS_AGAIN };
  }
  const result = await callElderRpc("elder_stop", { p_mode: mode });
  if (result.status === "error") return result;
  if (result.data === "ok") return { status: "ok" };
  return { status: "error", message: PRESS_AGAIN };
}

export type HelpResult =
  | { status: "ok"; reached: boolean } // reached: 발신인 휴대폰에 알림이 나갔는가
  | { status: "error"; message: string };

const HELP_WAIT_MS = 3000; // 알림이 나갔는지 기다리는 가장 긴 시간 [가정]

// 어르신이 "도와주세요"를 누르신다 (S15, decisions D13). 발신인 '지금 할 일' 맨 위에 뜨고,
// 발신인 휴대폰에도 알림을 보낸다 (B 묶음).
// 알림이 나간 것을 확인했을 때만 '알렸어요'라고 한다. 발신인이 알림을 안 켰거나 끊겼으면
// 직접 전화하시라고 말씀드린다 (12/29 UX 검토, 거짓 안심 금지). 요청은 어느 쪽이든 저장되어 있다.
// 이미 열린 요청('already')이어도 다시 보낸다: 앞의 알림이 실패했을 수 있고, 다시 누르신 것은 급하시다는 뜻이다.
export async function askHelp(): Promise<HelpResult> {
  const result = await callElderRpc("elder_help", {});
  if (result.status === "error") return result;
  if (result.data === "ok" || result.data === "already") {
    const sending = notifySenderOfHelp(result.deviceHash).catch((thrown) => {
      console.error("help push failed", thrown);
      return false;
    });
    after(() => sending.then(() => {})); // 3초를 넘겨도 보내기는 끝까지 한다
    const reached = await Promise.race([
      sending,
      new Promise<boolean>((ok) => setTimeout(() => ok(false), HELP_WAIT_MS)),
    ]);
    return { status: "ok", reached };
  }
  return { status: "error", message: ELDER_NOT_CONNECTED };
}

// S20 마지막 날 물음에 답하신다 / '잘못 눌렀어요'
export async function answerMonthCheck(
  checkId: string,
  answer: string,
): Promise<AnswerResult> {
  if (!isUuid(checkId) || !["none", "came", "unknown"].includes(answer)) {
    return { status: "error", message: PRESS_AGAIN };
  }
  const result = await callElderRpc(
    "elder_month_answer",
    { p_check_id: checkId, p_answer: answer },
    ANSWER_REFUSED.not_connected,
  );
  if (result.status === "error") return result;
  if (result.data === "ok") return { status: "ok" };
  return {
    status: "error",
    message: ANSWER_REFUSED[String(result.data)] ?? PRESS_AGAIN,
  };
}

export async function undoMonthAnswer(checkId: string): Promise<AnswerResult> {
  if (!isUuid(checkId)) return { status: "error", message: PRESS_AGAIN };
  const result = await callElderRpc(
    "elder_month_undo",
    { p_check_id: checkId },
    ANSWER_REFUSED.not_connected,
  );
  if (result.status === "error") return result;
  if (result.data === "ok") return { status: "ok" };
  return { status: "error", message: await undoRefusedText() };
}

// 되돌릴 수 없을 때 안내에 부르는 이름을 넣는다 (12/22 한국어 검수). 못 읽으면 '처음 연결해 드린 분'
async function undoRefusedText() {
  const me = await callElderRpc("elder_me", {}).catch(() => null);
  const row =
    me && me.status !== "error"
      ? (
          me.data as { sender_label?: string | null; family?: boolean }[] | null
        )?.[0]
      : null;
  return undoNotAllowed({
    label: row?.sender_label ?? null,
    family: row?.family === true,
  });
}

// 가족 모드: 처음 연결하신 뒤 "○○도 같이 봐요"에 [괜찮아요] (D35 2단계, 몰래 보지 않기 D13).
// 누르시기 전에는 물음 알림이 가지 않는다 (lib/send-asks.ts).
export async function agreeFamily(): Promise<StopResult> {
  const result = await callElderRpc("elder_family_ok", {});
  if (result.status === "error") return result;
  if (result.data === "ok") return { status: "ok" };
  return { status: "error", message: ELDER_NOT_CONNECTED };
}

// IPv6 주소의 앞 네 칸(/64). '::'로 줄여 쓴 주소는 여덟 칸으로 풀어서 자른다 (12/24 개발자 검토).
// IPv4(또는 IPv4를 품은 주소)는 그대로.
function ipv6Prefix(ip: string) {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail !== undefined && tail ? tail.split(":") : [];
  const fill =
    tail !== undefined
      ? Array(Math.max(8 - left.length - right.length, 0)).fill("0")
      : [];
  return [...left, ...fill, ...right]
    .slice(0, 4)
    .map((p) => p.replace(/^0+(?=.)/, ""))
    .join(":");
}
