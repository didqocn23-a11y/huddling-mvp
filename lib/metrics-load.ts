import type { SupabaseClient } from "@supabase/supabase-js";
import { isAskKind } from "./outgoing";
import { many } from "./form";
import type { MetricsInput } from "./metrics";

// S21·S22: 지표에 쓰는 기록을 읽어 온다. elderId를 주면 그분 것만 (지울 때 숫자를 남기려고).
// 내 어르신 것만 보인다 (RLS).
export async function loadMetricsInput(
  supabase: SupabaseClient,
  period: { from: string; to: string },
  today: string,
  elderId?: string,
): Promise<{
  input: MetricsInput | null;
  error: { message: string; code?: string } | null;
}> {
  const { from, to } = period;
  const start = `${from}T00:00:00+09:00`;
  // 한 분만 볼 때 거르는 조건 (없으면 빈 조건)
  const byElder = (col = "elder_id") => (elderId ? { [col]: elderId } : {});

  const [elders, messages, replies, occurrences, monthChecks, helps, stops] =
    await Promise.all([
      supabase
        .from("elders")
        .select("id, call_name, stopped_at")
        .match(byElder("id"))
        .order("created_at"),
      supabase
        .from("messages")
        .select(
          "id, elder_id, kind, status, send_date, sent_at, guardian_id, message_occurrences(occurrence_id)",
        )
        .match(byElder())
        .gte("send_date", from)
        .lte("send_date", to),
      // 답에는 elder_id 칸이 있다 (S12)
      supabase
        .from("replies")
        .select(
          "occurrence_id, elder_id, kind, reason, source, recorded_at, elder_initiated",
        )
        .match(byElder())
        .gte("recorded_at", start),
      supabase
        .from("occurrences")
        .select("id, elder_id, d0, month_mark")
        .match(byElder())
        .gte("d0", from)
        .lte("d0", to),
      supabase
        .from("month_checks")
        .select("elder_id, ask_date, status, answer, answered_at")
        .match(byElder())
        .gte("ask_date", from)
        .lte("ask_date", to),
      supabase
        .from("help_requests")
        .select("elder_id, requested_at")
        .match(byElder())
        .gte("requested_at", start),
      // 실험 지표는 어르신이 누르신 것만 센다 (발신인이 멈춘 것은 stopped_by = 'sender', 12/24)
      supabase
        .from("stop_events")
        .select("elder_id, mode, created_at")
        .match(byElder())
        .eq("stopped_by", "elder"),
    ]);
  const failed = [
    elders,
    messages,
    replies,
    occurrences,
    monthChecks,
    helps,
    stops,
  ].find((r) => r.error);
  if (failed?.error) return { input: null, error: failed.error };

  const linked = (m: { message_occurrences: unknown }) =>
    many(
      m.message_occurrences as
        | { occurrence_id: string }[]
        | { occurrence_id: string }
        | null,
    ).map((mo) => mo.occurrence_id);

  return {
    error: null,
    input: {
      from,
      to,
      today,
      elders: elders.data ?? [],
      asks: (messages.data ?? [])
        .filter((m) => isAskKind(m.kind) && m.guardian_id === null)
        .map((m) => ({ ...m, occurrenceIds: linked(m) })),
      guardianMessages: (messages.data ?? [])
        .filter((m) => m.guardian_id !== null && m.status === "sent")
        .map((m) => ({
          kind: m.kind,
          sent_at: m.sent_at,
          occurrenceIds: linked(m),
        })),
      replies: replies.data ?? [],
      occurrences: occurrences.data ?? [],
      monthChecks: monthChecks.data ?? [],
      helps: helps.data ?? [],
      stops: stops.data ?? [],
    },
  };
}
