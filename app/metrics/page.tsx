import { Suspense } from "react";
import Link from "next/link";
import { createClient, requirePageUser } from "@/lib/supabase/server";
import { formatKoreanMonth, todayKst } from "@/lib/dates";
import { ASK_KINDS } from "@/lib/outgoing";
import { computeMetrics, FOLLOW_DAYS, GOAL, type MetricsInput } from "@/lib/metrics";
import {
  METRICS_COUNTS_TITLE,
  METRICS_INITIATED_HOW,
  METRICS_MAIN_LINK,
  METRICS_PER_ELDER,
  METRICS_QUIT_MARK,
  METRICS_TITLE,
  METRICS_TRIAL_LINK,
  METRICS_TRIAL_NOTE,
  metricsAnswerRate,
  metricsDoubleStar,
  metricsGuardian,
  metricsHeadline,
  metricsHollowStar,
  metricsInitiated,
  metricsQuit,
  metricsSenderAnswered,
  metricsStar,
  metricsStayed,
  metricsStops,
  STAR_REASON_LABEL,
} from "@/lib/messages";
import { ErrorText } from "@/components/ui";
import { many, one, withCode } from "@/lib/form";

// S21 지표 (PRD 5장, decisions D16·D32). 보기만 하는 화면이다. 발신인이 새로 할 일은 없다.
// 기본은 실험 기간 2027년 1~3월. 12월 시험 기록은 따로 본다 (판정에 안 들어감).
const PERIODS = {
  main: { from: "2027-01-01", to: "2027-03-31" },
  trial: { from: "2026-12-01", to: "2026-12-31" },
} as const;

export default function MetricsPage({ searchParams }: PageProps<"/metrics">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-6">
      <header className="flex items-center justify-between">
        <h1>{METRICS_TITLE}</h1>
        <Link href="/today" className="rounded border border-gray-400 px-3 py-1 text-sm">
          오늘
        </Link>
      </header>
      <Suspense fallback={<p>불러오는 중…</p>}>
        {searchParams.then(({ period }) => (
          <Metrics period={period === "trial" ? "trial" : "main"} />
        ))}
      </Suspense>
    </main>
  );
}

async function Metrics({ period }: { period: keyof typeof PERIODS }) {
  await requirePageUser();
  const { from, to } = PERIODS[period];
  const today = todayKst();
  const supabase = await createClient();

  // 3일째 다시 여쭘·지정인 문자 뒤 기록이 기간 끝을 넘을 수 있어 앞뒤를 조금 넉넉히 읽는다
  const [elders, messages, replies, occurrences, monthChecks, helps, stops] = await Promise.all([
    supabase.from("elders").select("id, call_name, stopped_at").order("created_at"),
    supabase
      .from("messages")
      .select(
        "id, elder_id, kind, status, send_date, sent_at, guardian_id, message_occurrences(occurrence_id)",
      )
      .gte("send_date", from)
      .lte("send_date", to),
    supabase
      .from("replies")
      .select(
        "occurrence_id, kind, reason, source, recorded_at, elder_initiated, occurrences(elder_id)",
      )
      .gte("recorded_at", `${from}T00:00:00+09:00`),
    supabase
      .from("occurrences")
      .select("id, elder_id, d0, month_mark")
      .gte("d0", from)
      .lte("d0", to),
    supabase
      .from("month_checks")
      .select("elder_id, ask_date, status, answer, answered_at")
      .gte("ask_date", from)
      .lte("ask_date", to),
    supabase
      .from("help_requests")
      .select("elder_id, requested_at")
      .gte("requested_at", `${from}T00:00:00+09:00`),
    supabase.from("stop_events").select("elder_id, mode, created_at"),
  ]);
  const failed = [elders, messages, replies, occurrences, monthChecks, helps, stops].find(
    (r) => r.error,
  );
  if (failed?.error) {
    return (
      <ErrorText>
        {withCode("지표를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.", failed.error)}
      </ErrorText>
    );
  }

  const linked = (m: { message_occurrences: unknown }) =>
    many(
      m.message_occurrences as { occurrence_id: string }[] | { occurrence_id: string } | null,
    ).map((mo) => mo.occurrence_id);
  const input: MetricsInput = {
    from,
    to,
    today,
    elders: elders.data ?? [],
    asks: (messages.data ?? [])
      .filter((m) => (ASK_KINDS as readonly string[]).includes(m.kind) && m.guardian_id === null)
      .map((m) => ({ ...m, occurrenceIds: linked(m) })),
    guardianMessages: (messages.data ?? [])
      .filter((m) => m.guardian_id !== null && m.status === "sent")
      .map((m) => ({ kind: m.kind, sent_at: m.sent_at, occurrenceIds: linked(m) })),
    replies: (replies.data ?? []).map((r) => ({
      ...r,
      elder_id: (one(r.occurrences) as { elder_id: string } | null)?.elder_id ?? "",
    })),
    occurrences: occurrences.data ?? [],
    monthChecks: monthChecks.data ?? [],
    helps: helps.data ?? [],
    stops: stops.data ?? [],
  };
  const m = computeMetrics(input);

  return (
    <div className="flex flex-col gap-4">
      {period === "main" ? (
        <p className="text-lg font-bold" data-testid="metrics-headline">
          {metricsHeadline(m.goalsMet)}
        </p>
      ) : (
        <p className="text-lg font-bold">{METRICS_TRIAL_NOTE}</p>
      )}

      <ul className="flex flex-col gap-2">
        <li className="rounded border-2 border-black p-3">
          {metricsStayed(GOAL.stayed, m.stayed)}
        </li>
        <li className="rounded border-2 border-black p-3">
          {metricsAnswerRate(
            GOAL.answerRate,
            m.answer.rate,
            m.answer.selfAnswered,
            m.answer.reached,
          )}
          <span className="mt-1 block text-sm">
            {metricsSenderAnswered(m.answer.senderAnswered)}
          </span>
        </li>
        <li className="rounded border-2 border-black p-3">
          {metricsInitiated(GOAL.initiated, m.initiated)}
          <span className="mt-1 block text-sm">{METRICS_INITIATED_HOW}</span>
        </li>
        <li className="rounded border-2 border-black p-3">
          {metricsQuit(GOAL.quitLimit, m.quitEarly)}
        </li>
      </ul>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">{METRICS_COUNTS_TITLE}</h2>
        <ul className="flex flex-col gap-1">
          <li>
            {metricsStar(m.star.count)}
            {m.star.reasons.size > 0 && (
              <span className="block text-sm">
                {[...m.star.reasons]
                  .map(([k, n]) => `${STAR_REASON_LABEL[k] ?? k} ${n}`)
                  .join(" · ")}
              </span>
            )}
          </li>
          <li>{metricsHollowStar(m.hollowStar)}</li>
          <li>{metricsDoubleStar(m.doubleStar)}</li>
          <li>{metricsGuardian(m.guardian.sent, m.guardian.followed, FOLLOW_DAYS)}</li>
          <li>{metricsStops(m.stops.month, m.stops.all)}</li>
        </ul>
      </section>

      {/* 어르신별 표는 눌러야 펼쳐진다. 이름과 ✓/–만 (가이드라인 3-7) */}
      <details className="rounded border border-gray-300">
        <summary className="cursor-pointer p-3">{METRICS_PER_ELDER}</summary>
        <table className="m-3 mt-0 text-left">
          <thead>
            <tr>
              <th className="pr-4">어르신</th>
              {m.months.map((month) => (
                <th key={month} className="pr-4">
                  {formatKoreanMonth(`${month}-01`)}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {m.perElder.map((e) => (
              <tr key={e.id}>
                <td className="pr-4">{e.name}</td>
                {e.months.map((c) => (
                  <td key={c.month} className="pr-4">
                    {c.answered ? "✓" : "–"}
                  </td>
                ))}
                <td>{e.quit ? METRICS_QUIT_MARK : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <Link
        href={period === "main" ? "/metrics?period=trial" : "/metrics"}
        className="text-sm underline"
      >
        {period === "main" ? METRICS_TRIAL_LINK : METRICS_MAIN_LINK}
      </Link>
    </div>
  );
}
