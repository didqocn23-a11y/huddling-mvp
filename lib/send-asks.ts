import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nowTimeKst, todayKst } from "./dates";
import { MONTH_END_PUSH, elderPushBody, findForbidden } from "./messages";
import { ASK_KINDS, buildAskD1Previews } from "./outgoing";
import {
  lastGreetingByElder,
  linkOccurrences,
  saveOccurrences,
} from "./ask-messages";
import { sendToSubscriptions } from "./push";
import { addDays, isLastDayOfMonth, statusOn } from "./schedule";

// S11. 10분마다 불려서, 지금부터 10분 안에 연락 시간이 오는 '진행 중' 어르신께
// 그날 '다음 날 안부' 알림을 보낸다. 계산은 S7 미리 보기와 같은 buildAskD1Previews.
// - 이미 보냈거나 보내는 중인 것은 다시 보내지 않는다 (DB의 '하루 한 통' 규칙도 막는다).
// - 금지어·링크가 있으면 보내지 않고 '금지어로 막힘'으로 남긴다 (지킬 것 2).
// - 알림 글은 [1] 안부 + 첫 물음 한 줄, 은행 이름 없이 (D31, elderPushBody). 링크 없음. 누르면 어르신 화면(/a)이 열린다.
// - 연결된 기기가 없거나 알림이 안 닿으면 '안 닿음'으로 남기고, 발신인이 전화로 여쭙는다 (D20).
// - S20: 달력 마지막 날엔 '마지막 날 물음'도 한 번. 그날 다른 물음이 있으면 같은 알림에
//   "그리고 1가지 더 여쭤볼게요"로 붙이고, 없으면 마지막 날 알림만 따로 (12/16 UX 검토).

// 연락 시간이 지났는데 못 보낸 것(앞선 실행이 빠졌을 때)은 2시간까지만 따라잡는다 [가정]
const CATCH_UP_MINUTES = 120;
const LOOK_AHEAD_MINUTES = 10;

type ElderRow = {
  id: string;
  operator_id: string;
  call_name: string;
  contact_time: string;
  status: string;
  paused_month: string | null;
  family: boolean;
  family_ok_at: string | null;
};

export type SendSummary = {
  date: string;
  due: number; // 이번에 보낼 차례였던 어르신 수
  sent: number;
  notDelivered: number;
  blocked: number;
  skipped: number; // 이미 보냈거나 다른 실행이 보내는 중
  errors: number;
  monthEnd: number; // 마지막 날 물음을 맡은 어르신 수 (S20)
};

// 한국 시간 지금 몇 분째인지 (0~1439)
function nowKstMinutes(now: Date) {
  return timeMinutes(nowTimeKst(now));
}

function timeMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

// 이 어르신의 연락 시간이 이번에 보낼 차례인가
export function isDueNow(contactTime: string, nowMinutes: number) {
  const t = timeMinutes(contactTime);
  return (
    t <= nowMinutes + LOOK_AHEAD_MINUTES && t > nowMinutes - CATCH_UP_MINUTES
  );
}

export async function sendDueAsks(
  db: SupabaseClient,
  now = new Date(),
): Promise<SendSummary> {
  const date = todayKst();
  const nowMinutes = nowKstMinutes(now);
  const summary: SendSummary = {
    date,
    due: 0,
    sent: 0,
    notDelivered: 0,
    blocked: 0,
    skipped: 0,
    errors: 0,
    monthEnd: 0,
  };

  const { data: eldersData, error: elderError } = await db
    .from("elders")
    .select("id, operator_id, call_name, contact_time, status, paused_month, family, family_ok_at")
    .in("status", ["active", "paused_month"]);
  if (elderError) throw elderError;
  // S23: 정지된 발신인의 어르신에게는 보내지 않는다 (줄이 있고 suspended_at이 찬 발신인)
  const { data: suspendedRows, error: suspendedError } = await db
    .from("operator_status")
    .select("operator_id")
    .not("suspended_at", "is", null);
  if (suspendedError) throw suspendedError;
  const suspended = new Set((suspendedRows ?? []).map((r) => String(r.operator_id)));
  // 아예 멈추신 분은 위에서 빠지고, 이번 달만 쉬시는 분은 쉰 달이 지났을 때만 (S14)
  const dueElders = (eldersData as ElderRow[]).filter(
    (e) =>
      !suspended.has(String(e.operator_id)) &&
      // 가족 모드는 어르신이 "같이 봐요"에 괜찮다고 하신 뒤부터 (D35 2단계, D13)
      !(e.family && !e.family_ok_at) &&
      statusOn(e, date) === "active" &&
      isDueNow(String(e.contact_time), nowMinutes),
  );
  if (dueElders.length === 0) return summary;

  const elderIds = dueElders.map((e) => e.id);

  // S20 마지막 날: 어르신마다 한 번만 맡는다 (이미 있으면 다른 실행이 맡은 것)
  const monthClaims = new Map<string, string>(); // elderId → month_check id
  if (isLastDayOfMonth(date)) {
    const { data: claimed, error: claimError } = await db
      .from("month_checks")
      .upsert(
        dueElders.map((e) => ({ operator_id: e.operator_id, elder_id: e.id, ask_date: date })),
        { onConflict: "elder_id,ask_date", ignoreDuplicates: true },
      )
      .select("id, elder_id");
    if (claimError) throw claimError;
    for (const c of claimed ?? []) monthClaims.set(c.elder_id as string, c.id as string);
    summary.monthEnd = monthClaims.size;
  }
  const operatorIds = [...new Set(dueElders.map((e) => e.operator_id))];

  const [items, holidays, greetings, lastSent, todays, occurrences] =
    await Promise.all([
      db
        .from("items")
        .select(
          "id, elder_id, name, institution, repeat, due_day, due_month, kind",
        )
        .eq("active", true)
        .in("elder_id", elderIds),
      db.from("holidays").select("date, operator_id"),
      db.from("greeting_lines").select("id, item_kind, text, operator_id"),
      db
        .from("messages")
        .select("elder_id, greeting_line_id, send_date")
        .in("elder_id", elderIds)
        .lt("send_date", date)
        .eq("status", "sent")
        .not("greeting_line_id", "is", null)
        .order("send_date", { ascending: false }),
      // 발신인이 고쳐 둔 오늘 문자와, 이미 보냈거나 보내는 중인 오늘 문자
      db
        .from("messages")
        .select("id, elder_id, body, status")
        .in("elder_id", elderIds)
        .eq("send_date", date)
        .in("kind", ASK_KINDS)
        .is("guardian_id", null),
      // 답한 회차는 다시 묻지 않으려고 (S16). D+3을 넉넉히 덮는다.
      db
        .from("occurrences")
        .select("item_id, due_date, state")
        .in("elder_id", elderIds)
        .gte("d0", addDays(date, -40)),
    ]);
  for (const r of [items, holidays, greetings, lastSent, todays, occurrences]) {
    if (r.error) throw r.error;
  }

  // '보냄'인 문자만 지난번으로 센다. '오늘' 화면 미리 보기도 같은 기준 (12/14 사용자 결정)
  const lastGreetings = lastGreetingByElder(lastSent.data ?? []);
  const todayByElder = new Map(
    (todays.data ?? []).map((m) => [m.elder_id as string, m]),
  );

  // 공휴일·안부 예시는 기본 목록 + 그 발신인 것
  for (const operatorId of operatorIds) {
    const mine = dueElders.filter((e) => e.operator_id === operatorId);
    const previews = buildAskD1Previews({
      date,
      elders: mine,
      items: items.data ?? [],
      holidays: new Set(
        (holidays.data ?? [])
          .filter((h) => h.operator_id === null || h.operator_id === operatorId)
          .map((h) => h.date as string),
      ),
      greetings: (greetings.data ?? []).filter(
        (g) => g.operator_id === null || g.operator_id === operatorId,
      ),
      lastGreetingByElder: lastGreetings,
      occurrences: occurrences.data ?? [],
      today: date,
    });

    for (const preview of previews) {
      summary.due += 1;
      try {
        const monthId = monthClaims.get(preview.elderId);
        const result = await sendOne(
          db,
          operatorId,
          preview,
          todayByElder.get(preview.elderId),
          !!monthId,
        );
        summary[result] += 1;
        // 같은 알림으로 마지막 날 물음까지 여쭸으면 그 결과를 같이 남긴다
        if (monthId && (result === "sent" || result === "notDelivered")) {
          await markMonthCheck(db, monthId, result === "sent" ? null : "push_error");
          monthClaims.delete(preview.elderId);
        }
      } catch {
        summary.errors += 1;
      }
    }
  }

  // 그날 다른 물음이 없었던 분(또는 같이 못 보낸 분)께는 마지막 날 알림만 따로
  for (const [elderId, monthId] of monthClaims) {
    try {
      const subs = await elderSubscriptions(db, elderId);
      if (subs.length === 0) {
        await markMonthCheck(db, monthId, "no_device");
        continue;
      }
      const result = await sendToSubscriptions(db, subs, MONTH_END_PUSH);
      await markMonthCheck(db, monthId, result.anySent ? null : result.allGone ? "push_gone" : "push_error");
    } catch {
      summary.errors += 1;
    }
  }

  return summary;
}

// 마지막 날 물음을 보낸 결과. failReason이 없으면 닿음
async function markMonthCheck(db: SupabaseClient, id: string, failReason: string | null) {
  await db
    .from("month_checks")
    .update(
      failReason
        ? { status: "failed", fail_reason: failReason }
        : { status: "sent", sent_at: new Date().toISOString() },
    )
    .eq("id", id);
}

// 그분의 연결된 기기 중 알림이 닿는 곳
async function elderSubscriptions(db: SupabaseClient, elderId: string) {
  const { data: devices, error: devError } = await db
    .from("elder_devices")
    .select("id")
    .eq("elder_id", elderId)
    .is("revoked_at", null);
  if (devError) throw devError;
  const deviceIds = (devices ?? []).map((d) => d.id);
  if (deviceIds.length === 0) return [];
  const { data: subs, error: subError } = await db
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("device_id", deviceIds)
    .is("failed_at", null);
  if (subError) throw subError;
  return subs ?? [];
}

type Preview = ReturnType<typeof buildAskD1Previews>[number];
type TodayMessage = { id: string; body: string; status: string } | undefined;

async function sendOne(
  db: SupabaseClient,
  operatorId: string,
  preview: Preview,
  existing: TodayMessage,
  withMonthEnd = false,
): Promise<"sent" | "notDelivered" | "blocked" | "skipped"> {
  if (existing && existing.status !== "preview") return "skipped";

  // 1) 회차
  const { data: occurrences, error: occError } = await saveOccurrences(
    db,
    operatorId,
    preview.elderId,
    preview.items,
  );
  if (occError || !occurrences) throw occError ?? new Error("occurrences");

  // 2) 문자를 '보내는 중'(scheduled)으로 잡는다. 다른 실행이 먼저 잡았으면 그만둔다.
  let messageId: string;
  let body: string;
  if (existing) {
    const { data, error } = await db
      .from("messages")
      .update({ status: "scheduled" })
      .eq("id", existing.id)
      .eq("status", "preview")
      .select("id, body");
    if (error) throw error;
    if (!data || data.length === 0) return "skipped";
    messageId = data[0].id;
    body = data[0].body; // 발신인이 고쳐 둔 문안
  } else {
    const { data, error } = await db
      .from("messages")
      .insert({
        operator_id: operatorId,
        elder_id: preview.elderId,
        kind: preview.kind,
        send_date: preview.sendDate,
        send_time: preview.sendTime,
        body: preview.body,
        status: "scheduled",
        greeting_line_id: preview.greetingLineId,
      })
      .select("id, body")
      .single();
    if (error) {
      if (error.code === "23505") return "skipped"; // 하루 한 통 규칙: 이미 있음
      throw error;
    }
    messageId = data.id;
    body = data.body;
  }

  await linkOccurrences(db, operatorId, messageId, occurrences);

  const finish = (fields: Record<string, unknown>) =>
    db.from("messages").update(fields).eq("id", messageId);

  // 3) 금지어·링크 검사 (고친 문안까지)
  if (findForbidden(body).length > 0) {
    await finish({ status: "needs_review", fail_reason: "forbidden" });
    return "blocked";
  }

  // 4) 그분의 연결된 기기 중 알림이 닿는 곳
  const subs = await elderSubscriptions(db, preview.elderId);

  if (!subs || subs.length === 0) {
    await finish({
      status: "failed",
      channel: "push",
      fail_reason: "no_device",
    });
    return "notDelivered";
  }

  const result = await sendToSubscriptions(
    db,
    subs,
    elderPushBody(
      body,
      preview.items.map((i) => i.institution),
      withMonthEnd ? 1 : 0,
    ),
  );
  if (result.anySent) {
    await finish({
      status: "sent",
      channel: "push",
      sent_at: new Date().toISOString(),
    });
    return "sent";
  }
  await finish({
    status: "failed",
    channel: "push",
    fail_reason: result.allGone ? "push_gone" : "push_error",
  });
  return "notDelivered";
}
