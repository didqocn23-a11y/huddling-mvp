import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { todayKst } from "./dates";
import { findForbidden } from "./messages";
import { buildAskD1Previews } from "./outgoing";
import { sendPush } from "./push";

// S11. 10분마다 불려서, 지금부터 10분 안에 연락 시간이 오는 '진행 중' 어르신께
// 그날 '다음 날 안부' 알림을 보낸다. 계산은 S7 미리 보기와 같은 buildAskD1Previews.
// - 이미 보냈거나 보내는 중인 것은 다시 보내지 않는다 (DB의 '하루 한 통' 규칙도 막는다).
// - 금지어·링크가 있으면 보내지 않고 '금지어로 막힘'으로 남긴다 (지킬 것 2).
// - 알림 글은 [1] 안부 한 줄뿐. 링크 없음. 누르면 어르신 화면(/a)이 열린다.
// - 연결된 기기가 없거나 알림이 안 닿으면 '안 닿음'으로 남기고, 발신인이 전화로 여쭙는다 (D20).

// 연락 시간이 지났는데 못 보낸 것(앞선 실행이 빠졌을 때)은 2시간까지만 따라잡는다 [가정]
const CATCH_UP_MINUTES = 120;
const LOOK_AHEAD_MINUTES = 10;
const FALLBACK_PUSH_BODY = "오늘 여쭐 것이 있어요.";

type ElderRow = {
  id: string;
  operator_id: string;
  call_name: string;
  contact_time: string;
  status: string;
};

export type SendSummary = {
  date: string;
  due: number; // 이번에 보낼 차례였던 어르신 수
  sent: number;
  notDelivered: number;
  blocked: number;
  skipped: number; // 이미 보냈거나 다른 실행이 보내는 중
  errors: number;
};

// 한국 시간 지금 몇 분째인지 (0~1439)
function nowKstMinutes(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value);
  const m = Number(parts.find((p) => p.type === "minute")?.value);
  return h * 60 + m;
}

function timeMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

// 이 어르신의 연락 시간이 이번에 보낼 차례인가
export function isDueNow(contactTime: string, nowMinutes: number) {
  const t = timeMinutes(contactTime);
  return t <= nowMinutes + LOOK_AHEAD_MINUTES && t > nowMinutes - CATCH_UP_MINUTES;
}

// 알림 글: 문안의 첫 줄([1] 안부)만
export function pushBodyFrom(messageBody: string) {
  const first = messageBody.split("\n")[0]?.trim();
  return first || FALLBACK_PUSH_BODY;
}

export async function sendDueAsks(db: SupabaseClient, now = new Date()): Promise<SendSummary> {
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
  };

  const { data: eldersData, error: elderError } = await db
    .from("elders")
    .select("id, operator_id, call_name, contact_time, status")
    .eq("status", "active");
  if (elderError) throw elderError;
  const dueElders = (eldersData as ElderRow[]).filter((e) =>
    isDueNow(String(e.contact_time), nowMinutes),
  );
  if (dueElders.length === 0) return summary;

  const elderIds = dueElders.map((e) => e.id);
  const operatorIds = [...new Set(dueElders.map((e) => e.operator_id))];

  const [items, holidays, greetings, lastSent, todays] = await Promise.all([
    db
      .from("items")
      .select("id, elder_id, name, institution, repeat, due_day, due_month")
      .eq("active", true)
      .in("elder_id", elderIds),
    db.from("holidays").select("date, operator_id"),
    db.from("greeting_lines").select("id, item_name, text, operator_id"),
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
      .eq("kind", "ask_d1")
      .is("guardian_id", null),
  ]);
  for (const r of [items, holidays, greetings, lastSent, todays]) if (r.error) throw r.error;

  const lastGreetingByElder = new Map<string, string>();
  for (const row of lastSent.data ?? []) {
    if (!lastGreetingByElder.has(row.elder_id)) {
      lastGreetingByElder.set(row.elder_id, row.greeting_line_id as string);
    }
  }
  const todayByElder = new Map((todays.data ?? []).map((m) => [m.elder_id as string, m]));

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
      lastGreetingByElder,
    });

    for (const preview of previews) {
      summary.due += 1;
      try {
        const result = await sendOne(db, operatorId, preview, todayByElder.get(preview.elderId));
        summary[result] += 1;
      } catch {
        summary.errors += 1;
      }
    }
  }

  return summary;
}

type Preview = ReturnType<typeof buildAskD1Previews>[number];
type TodayMessage = { id: string; body: string; status: string } | undefined;

async function sendOne(
  db: SupabaseClient,
  operatorId: string,
  preview: Preview,
  existing: TodayMessage,
): Promise<"sent" | "notDelivered" | "blocked" | "skipped"> {
  if (existing && existing.status !== "preview") return "skipped";

  // 1) 회차
  const { data: occurrences, error: occError } = await db
    .from("occurrences")
    .upsert(
      preview.items.map((i) => ({
        operator_id: operatorId,
        elder_id: preview.elderId,
        item_id: i.itemId,
        due_date: i.dueDate,
        d0: i.d0,
      })),
      { onConflict: "item_id,due_date" },
    )
    .select("id");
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
        kind: "ask_d1",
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

  await db.from("message_occurrences").upsert(
    occurrences.map((o) => ({
      message_id: messageId,
      occurrence_id: o.id,
      operator_id: operatorId,
    })),
    { onConflict: "message_id,occurrence_id", ignoreDuplicates: true },
  );

  const finish = (fields: Record<string, unknown>) =>
    db.from("messages").update(fields).eq("id", messageId);

  // 3) 금지어·링크 검사 (고친 문안까지)
  if (findForbidden(body).length > 0) {
    await finish({ status: "needs_review", fail_reason: "forbidden" });
    return "blocked";
  }

  // 4) 그분의 연결된 기기 중 알림이 닿는 곳
  const { data: devices, error: devError } = await db
    .from("elder_devices")
    .select("id")
    .eq("elder_id", preview.elderId)
    .is("revoked_at", null);
  if (devError) throw devError;
  const deviceIds = (devices ?? []).map((d) => d.id);
  const { data: subs, error: subError } = deviceIds.length
    ? await db
        .from("push_subscriptions")
        .select("id, endpoint, p256dh, auth")
        .in("device_id", deviceIds)
        .is("failed_at", null)
    : { data: [], error: null };
  if (subError) throw subError;

  if (!subs || subs.length === 0) {
    await finish({ status: "failed", channel: "push", fail_reason: "no_device" });
    return "notDelivered";
  }

  const text = pushBodyFrom(body);
  const results = await Promise.all(subs.map((s) => sendPush(s, text)));
  const goneIds = subs.filter((_, i) => results[i].status === "gone").map((s) => s.id);
  if (goneIds.length > 0) {
    await db
      .from("push_subscriptions")
      .update({ failed_at: new Date().toISOString() })
      .in("id", goneIds);
  }

  if (results.some((r) => r.status === "sent")) {
    await finish({ status: "sent", channel: "push", sent_at: new Date().toISOString() });
    return "sent";
  }
  await finish({
    status: "failed",
    channel: "push",
    fail_reason: goneIds.length === subs.length ? "push_gone" : "push_error",
  });
  return "notDelivered";
}

