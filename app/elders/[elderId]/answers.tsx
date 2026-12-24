import { createClient } from "@/lib/supabase/server";
import { formatKoreanMonthDay, todayKst } from "@/lib/dates";
import { addDays, TIMELINE } from "@/lib/schedule";
import {
  NO_REPLY_YET,
  RECORD_EMPTY,
  RECORD_HISTORY,
  RECORD_INITIATED_MARK,
  RECORD_UNDONE_MARK,
  RECORD_TITLE,
  replyLabel,
} from "@/lib/messages";
import { ErrorText } from "@/components/ui";
import { latestFirst, one } from "@/lib/form";
import { RecordForm } from "./record-form";

// 마지막 연락(D+45)이 끝나지 않은 회차까지 보여 준다
const RECENT_DAYS = TIMELINE.last;

type Reply = {
  kind: string;
  reason: string | null;
  source: string;
  note: string | null;
  elder_initiated: boolean;
  recorded_at: string;
};

// 어르신 한 분의 회차별 답. 웹앱이 어려운 분은 발신인이 전화로 여쭙고 대신 기록한다 (S13).
export async function AnswersSection({ elderId }: { elderId: string }) {
  // 내 회차만 보인다. 걸러 내는 일은 DB 권한(RLS)이 한다.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("occurrences")
    .select(
      "id, d0, state, items(name, institution), replies(kind, reason, source, note, elder_initiated, recorded_at)",
    )
    .eq("elder_id", elderId)
    .gte("d0", addDays(todayKst(), -RECENT_DAYS))
    .order("d0", { ascending: false });
  // 어르신이 되돌린 답 (읽기 권한: 자기 어르신 것만). 못 읽으면 없는 것처럼 둔다.
  const undos = data?.length
    ? await supabase
        .from("reply_undos")
        .select("occurrence_id, kind, reason, recorded_at")
        .in(
          "occurrence_id",
          data.map((o) => o.id),
        )
    : null;

  return (
    <section id="answers" className="flex flex-col gap-3">
      <h2 className="font-bold">{RECORD_TITLE}</h2>
      {error ? (
        <ErrorText>
          회차를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.
        </ErrorText>
      ) : data.length === 0 ? (
        <p className="rounded border border-dashed border-gray-400 p-4 text-gray-600">
          {RECORD_EMPTY}
        </p>
      ) : (
        <ul
          data-testid="occurrence-list"
          className="flex flex-col divide-y divide-gray-200 rounded border border-gray-300"
        >
          {data.map((o) => {
            const item = one(o.items) as {
              name: string;
              institution: string;
            } | null;
            // 가장 나중 답이 맨 앞
            const replies = latestFirst(o.replies as Reply[] | null);
            const latest = replies[0];
            // 앞선 답: 지금 답 앞의 답 + 되돌리신 답, 나중 것이 앞
            const history = [
              ...replies
                .slice(1)
                .map((r) => ({
                  at: r.recorded_at,
                  text: replyLabel(r.kind, r.reason, r.source),
                })),
              ...(undos?.data ?? [])
                .filter((u) => u.occurrence_id === o.id)
                .map((u) => ({
                  at: u.recorded_at as string,
                  text: `${replyLabel(u.kind, u.reason, "elder")} ${RECORD_UNDONE_MARK}`,
                })),
            ].sort((a, b) => b.at.localeCompare(a.at));
            return (
              <li key={o.id} className="flex flex-col gap-2 p-3">
                <p>
                  <span className="font-medium">
                    {item ? `${item.name} (${item.institution})` : "?"}
                  </span>{" "}
                  · {formatKoreanMonthDay(o.d0)}
                </p>
                {/* 챙길 답(안 냈어요·모르겠어요)은 굵게 (12/15 사용자: ★ 대신 눈에 띄게) */}
                <p
                  data-testid="occurrence-answer"
                  className={
                    latest && latest.kind !== "paid" ? "font-bold" : undefined
                  }
                >
                  {latest
                    ? replyLabel(latest.kind, latest.reason, latest.source)
                    : NO_REPLY_YET}
                  {latest?.note && (
                    <span className="text-gray-600"> — “{latest.note}”</span>
                  )}
                  {replies.some((r) => r.elder_initiated) && (
                    <span data-testid="elder-initiated">
                      {" "}
                      · {RECORD_INITIATED_MARK}
                    </span>
                  )}
                </p>
                {history.length > 0 && (
                  <p className="text-sm text-gray-600">
                    {RECORD_HISTORY}: {history.map((h) => h.text).join(" → ")}
                  </p>
                )}
                <RecordForm occurrenceId={o.id} hasAnswer={Boolean(latest)} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
