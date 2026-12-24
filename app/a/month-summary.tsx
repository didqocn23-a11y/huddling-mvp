import { formatKoreanMonthDay } from "@/lib/dates";
import {
  MONTH_BASIS,
  MONTH_LIST_TITLE,
  monthSenderCheck,
  monthStatusText,
  type Sender,
} from "@/lib/messages";
import type { MonthSummary } from "@/lib/month-summary";

// 이번 달 요약 (D34). 물음이 없는 날, 어르신의 "이번 달 다 나갔나? 밀린 건 없나?"에 답한다.
// 첫 줄이 답(가장 크게), 그 아래 그래서 어떤지·다음은 언제(Predictable hint), 그 아래 이번 달 목록.
// 버튼이 아니라 읽기만 하는 글이다 (화면을 늘리지 않기 D28과의 균형, 가이드라인 2-1이 앞선다).
// 지금은 흑백 구조만 (D33).

const MARK = {
  paid: "✓",
  resolved: "✓",
  unpaid: "!",
  unknown: "!",
  upcoming: "·",
  checking: "·",
} as const;

export function MonthSummaryView({
  summary,
  sender,
}: {
  summary: MonthSummary;
  sender: Sender;
}) {
  return (
    <section data-testid="month-summary" className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-lg border-4 border-black p-4">
        <p
          data-testid="month-headline"
          className="text-3xl font-bold leading-snug"
        >
          {summary.headline}
        </p>
        {summary.lines.map((line) => (
          <p key={line} className="text-2xl leading-snug">
            {line}
          </p>
        ))}
      </div>
      {summary.showBasis && <p className="text-xl">{MONTH_BASIS}</p>}

      {summary.rows.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-2xl font-bold">
            {MONTH_LIST_TITLE(summary.monthDate)}
          </p>
          <ul className="flex flex-col gap-3">
            {summary.rows.map((r) => (
              <li
                key={`${r.d0}-${r.name}`}
                data-testid="month-row"
                className="flex flex-col border-b-2 pb-2 text-2xl leading-snug"
              >
                <span className="font-bold">
                  {MARK[r.status]} {formatKoreanMonthDay(r.d0)} {r.name}
                </span>
                <span>
                  {monthStatusText(r.status, r.d0, summary.today, sender)}
                  {r.bySender && ` (${monthSenderCheck(sender)})`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
