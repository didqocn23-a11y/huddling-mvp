import { Suspense } from "react";
import Link from "next/link";
import { createClient, requirePageUser } from "@/lib/supabase/server";
import { formatKoreanMonth, todayKst } from "@/lib/dates";
import {
  computeMetrics,
  FOLLOW_DAYS,
  GOAL,
  PERIODS,
  type PeriodKey,
  withDeleted,
} from "@/lib/metrics";
import { loadMetricsInput } from "@/lib/metrics-load";
import {
  METRICS_COUNTS_TITLE,
  METRICS_INITIATED_HOW,
  METRICS_MAIN_LINK,
  METRICS_ABOUT,
  METRICS_LOAD_FAILED,
  METRICS_PER_ELDER_TRIAL_HINT,
  metricsAnswerCount,
  metricsPerElder,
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
  metricsDeleted,
  metricsQuit,
  metricsSenderAnswered,
  metricsStar,
  metricsStayed,
  metricsStops,
  STAR_REASON_LABEL,
} from "@/lib/messages";
import { ErrorText } from "@/components/ui";
import { withCode } from "@/lib/form";

// S21 지표 (PRD 5장, decisions D16·D32). 보기만 하는 화면이다. 발신인이 새로 할 일은 없다.
// 기본은 실험 기간 2027년 1~3월. 12월 시험 기록은 따로 본다 (판정에 안 들어감).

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

async function Metrics({ period }: { period: PeriodKey }) {
  await requirePageUser();
  const today = todayKst();
  const supabase = await createClient();
  const [{ input, error }, deletions] = await Promise.all([
    loadMetricsInput(supabase, PERIODS[period], today),
    // 지운 분 숫자 (S22, 이름 없음)
    supabase.from("deletions").select("deleted_on, snapshot"),
  ]);
  const failed = error ?? deletions.error;
  if (!input || failed) {
    return (
      <ErrorText>
        {withCode(METRICS_LOAD_FAILED, failed ?? {})}
      </ErrorText>
    );
  }
  const m = withDeleted(computeMetrics(input), deletions.data ?? [], period);
  const main = period === "main";

  return (
    <div className="flex flex-col gap-4">
      {period === "main" ? (
        <div className="flex flex-col gap-1">
          <p>{METRICS_ABOUT}</p>
          <p className="text-lg font-bold" data-testid="metrics-headline">
            {metricsHeadline(m.goalsMet)}
          </p>
        </div>
      ) : (
        <p className="text-lg font-bold">{METRICS_TRIAL_NOTE}</p>
      )}

      <ul className="flex flex-col gap-2">
        <li className="rounded border-2 border-black p-3">
          {metricsStayed(GOAL.stayed, m.stayed, main && m.stayed >= GOAL.stayed)}
        </li>
        <li className="rounded border-2 border-black p-3">
          {metricsAnswerRate(
            GOAL.answerRate,
            m.answer.rate,
            main && m.answer.rate !== null && m.answer.rate >= GOAL.answerRate,
          )}
          <span className="mt-1 block text-sm">
            {metricsAnswerCount(m.answer.selfAnswered, m.answer.reached)}
          </span>
          <span className="mt-1 block text-sm">
            {metricsSenderAnswered(m.answer.senderAnswered)}
          </span>
        </li>
        <li className="rounded border-2 border-black p-3">
          {metricsInitiated(GOAL.initiated, m.initiated, main && m.initiated >= GOAL.initiated)}
          <span className="mt-1 block text-sm">{METRICS_INITIATED_HOW}</span>
        </li>
        <li className="rounded border-2 border-black p-3">
          {metricsQuit(GOAL.quitLimit, m.quitEarly)}
          {m.deleted > 0 && <span className="mt-1 block text-sm">{metricsDeleted(m.deleted)}</span>}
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
        <summary className="cursor-pointer p-3">{metricsPerElder(!main)}</summary>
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
        {main && <p className="m-3 mt-0 text-sm text-gray-600">{METRICS_PER_ELDER_TRIAL_HINT}</p>}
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
