import type { SupabaseClient } from "@supabase/supabase-js";
import {
  GUARDIAN_NO_REPLY_KIND,
  NO_REPLY_MAX_DAYS,
  noReplyDue,
  type GuardianNoticeElder,
  type NoReplyOccurrence,
} from "./guardian-notice";
import { many } from "./form";
import { isSentElderAsk } from "./outgoing";
import { addDays } from "./schedule";
import { toKstDate } from "./dates";

// S18 '답 없음' 칸을 '지금 할 일'과 '보냄' 기록이 같은 규칙으로 계산한다 (lib/guardian-notice.ts noReplyDue).
// 어르신마다: 칸에 들어갈 회차, 날수, 지정인마다 이미 '보냄'을 누른 때.

type Linked = {
  id: string;
  kind: string;
  status: string;
  send_date: string;
  guardian_id: string | null;
  sent_at: string | null;
};

export type NoReplyResult = {
  occurrences: NoReplyOccurrence[];
  occurrenceIds: string[];
  days: number;
  partial: boolean; // 다른 물음에는 답하심 → 문안이 달라진다
  sent: Map<string, { id: string; sent_at: string }>; // guardianId → 보낸 기록
};

export async function loadNoReply(
  supabase: SupabaseClient,
  elders: (GuardianNoticeElder & { id: string })[],
  today: string,
): Promise<{ data: Map<string, NoReplyResult>; error: { message: string; code?: string } | null }> {
  const result = new Map<string, NoReplyResult>();
  if (elders.length === 0) return { data: result, error: null };
  const ids = elders.map((e) => e.id);
  const from = addDays(today, -NO_REPLY_MAX_DAYS);

  const [occs, replies] = await Promise.all([
    supabase
      .from("occurrences")
      .select(
        "id, elder_id, d0, state, message_occurrences(messages(id, kind, status, send_date, guardian_id, sent_at))",
      )
      .in("elder_id", ids)
      .eq("state", "pending")
      .gte("d0", from),
    // 그 어르신이 직접 답하신 때 (아무 물음이나)
    supabase
      .from("replies")
      .select("elder_id, recorded_at")
      .in("elder_id", ids)
      .eq("source", "elder")
      .gte("recorded_at", `${addDays(from, -1)}T00:00:00+09:00`),
  ]);
  const error = occs.error ?? replies.error;
  if (error) return { data: result, error };

  for (const elder of elders) {
    const mine = (occs.data ?? []).filter((o) => o.elder_id === elder.id);
    if (mine.length === 0) continue;
    const messagesOf = (o: (typeof mine)[number]) =>
      ((o.message_occurrences ?? []) as { messages: Linked | Linked[] | null }[]).flatMap((mo) =>
        many(mo.messages),
      );
    const input: NoReplyOccurrence[] = mine.map((o) => ({
      id: o.id,
      d0: o.d0,
      state: o.state,
      askDates: messagesOf(o)
        .filter(isSentElderAsk)
        .map((m) => m.send_date),
    }));
    const replyDates = (replies.data ?? [])
      .filter((r) => r.elder_id === elder.id)
      .map((r) => toKstDate(r.recorded_at));
    const due = noReplyDue(input, elder, replyDates, today);
    if (!due) continue;
    const sent = new Map<string, { id: string; sent_at: string }>();
    for (const o of mine.filter((o) => due.occurrenceIds.includes(o.id))) {
      for (const m of messagesOf(o)) {
        if (
          m.kind === GUARDIAN_NO_REPLY_KIND &&
          m.guardian_id &&
          m.status === "sent" &&
          m.sent_at &&
          m.sent_at >= (sent.get(m.guardian_id)?.sent_at ?? "") // 가장 최근 것만 남긴다
        ) {
          sent.set(m.guardian_id, { id: m.id, sent_at: m.sent_at });
        }
      }
    }
    result.set(elder.id, { ...due, sent });
  }
  return { data: result, error: null };
}
