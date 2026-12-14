import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendNotification, WebPushError } from "web-push";

// 웹 푸시(브라우저 알림) 보내기 (decisions D20·D23).
// 비밀 키 VAPID_PRIVATE_KEY는 Vercel 환경 변수와 .env.local에만 둔다. 코드·GitHub에 쓰지 않는다.
// 알림 글에는 링크를 넣지 않는다. 알림을 누르면 public/sw.js가 어르신 화면(/a)을 연다 (지킬 것 2).

export const PUSH_TITLE = "통장안부";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

// sent: 보냄 / gone: 그 휴대폰에 더는 닿지 않음 (알림을 껐거나 앱·크롬 정보를 지움)
// error: 우리 쪽 설정 문제나 잠깐의 오류 (휴대폰 탓이 아님)
export type PushResult = { status: "sent" } | { status: "gone" } | { status: "error"; code: string };

export function pushConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export async function sendPush(target: PushTarget, body: string): Promise<PushResult> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return { status: "error", code: "no_key" };

  try {
    await sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify({ title: PUSH_TITLE, body }),
      {
        vapidDetails: {
          // 알림 회사가 '누가 보냈나' 연락처로 보는 값. 사이트 주소를 쓴다.
          subject: process.env.VAPID_SUBJECT ?? "https://huddling-mvp-delta.vercel.app",
          publicKey,
          privateKey,
        },
        TTL: 60 * 60 * 24, // 휴대폰이 꺼져 있으면 하루까지 기다렸다 전한다
        urgency: "high",
      },
    );
    return { status: "sent" };
  } catch (err) {
    if (err instanceof WebPushError) {
      // 404·410: 구독이 없어짐. 403: 다른 열쇠로 만든 구독이라 이 열쇠로는 영영 못 보냄
      if ([403, 404, 410].includes(err.statusCode)) return { status: "gone" };
      return { status: "error", code: String(err.statusCode) };
    }
    return { status: "error", code: "network" };
  }
}

export type Subscription = PushTarget & { id: string };

// 여러 구독(같은 분의 휴대폰들)에 같은 알림을 보내고, 더는 닿지 않는 구독은 '닿지 않음'(failed_at)으로 표시한다.
// 시험 알림(S10)·정해진 시간 알림(S11)은 어르신 휴대폰, '도와주세요' 알림은 발신인 휴대폰(sender_push_subscriptions).
// - anySent: 한 곳이라도 닿음
// - allGone: 모든 곳이 더는 닿지 않음 (알림을 껐거나 정보를 지움)
// - errorCode: 닿지 않은 것 중 우리 쪽 오류가 있으면 그 코드
export async function sendToSubscriptions(
  db: SupabaseClient,
  subs: Subscription[],
  body: string,
  table: "push_subscriptions" | "sender_push_subscriptions" = "push_subscriptions",
) {
  const results = await Promise.all(subs.map((sub) => sendPush(sub, body)));
  const goneIds = subs.filter((_, i) => results[i].status === "gone").map((sub) => sub.id);
  if (goneIds.length > 0) {
    await db
      .from(table)
      .update({ failed_at: new Date().toISOString() })
      .in("id", goneIds);
  }
  const failed = results.find((r) => r.status === "error");
  return {
    anySent: results.some((r) => r.status === "sent"),
    allGone: subs.length > 0 && goneIds.length === subs.length,
    errorCode: failed && "code" in failed ? failed.code : null,
  };
}
