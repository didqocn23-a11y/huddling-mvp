"use client";

import { Check, Chevron, ELDER_MAIN, ELDER_OTHER } from "@/components/elder-ui";
import {
  DAYS_AHEAD,
  DAYS_ASK,
  DAYS_PAST,
  DAYS_TITLE,
  dayDistance,
  letterAgain,
  LETTER_BACK,
  LETTER_OPEN,
  LETTER_WORD,
  MONTH_BASIS,
} from "@/lib/messages";
import type { Letter } from "@/lib/letters";
import { daysBetween, formatKoreanMonthDayWeekday } from "@/lib/schedule";
import type { Answered } from "./letter-pages";

// 돈 나가는 날 (12/28 사용자가 정한 시안: 종류별이 아니라 날짜별).
// 답하실 날 → 앞으로 나갈 날 → 지난 날. 누르는 것은 '편지 열기' 버튼뿐이고 나머지는 읽는 글이다.

export type DayRow = {
  d0: string;
  name: string;
  institution: string | null; // 답하실 수 있는 돈만 안다 (목록 자료에는 아직 은행 이름이 없다)
  questionId: string | null; // 지금 답하실 수 있는 물음
  status: string; // 지난 날의 답 ("나갔어요")
  done: boolean; // ✓를 붙일 것
};

type Day = { d0: string; rows: DayRow[]; ask: string | null; again: { id: string; title: string }[] };

export function DayList({
  rows,
  notes,
  today,
  letters,
  answers,
  onBack,
  onOpen,
}: {
  rows: DayRow[];
  notes: string[];
  today: string;
  letters: Letter[];
  answers: Record<string, Answered>;
  onBack: () => void;
  onOpen: (questionId: string) => void;
}) {
  const days: Day[] = [...new Set(rows.map((r) => r.d0))].sort().map((d0) => {
    const list = rows.filter((r) => r.d0 === d0);
    const ids = list.flatMap((r) => (r.questionId ? [r.questionId] : []));
    return {
      d0,
      rows: list,
      ask: ids.find((id) => !answers[id]) ?? null,
      // 방금 답하신 편지마다 하나씩: 다시 열어 '잘못 눌렀어요'를 누르실 수 있다 (2-4)
      again: letters.flatMap((l) => {
        const id =
          l.type === "money" && l.questions.find((q) => q.d0 === d0 && answers[q.id])?.id;
        return id ? [{ id, title: l.title }] : [];
      }),
    };
  });
  const month = letters.find((l) => l.type === "month" && answers[l.key]);
  const parts = [
    { title: DAYS_ASK, days: days.filter((d) => d.ask) },
    { title: DAYS_AHEAD, days: days.filter((d) => !d.ask && d.d0 >= today) },
    { title: DAYS_PAST, days: days.filter((d) => !d.ask && d.d0 < today).reverse(), past: true },
  ].filter((p) => p.days.length > 0);

  const statusOf = (r: DayRow) => {
    const now = r.questionId ? answers[r.questionId] : null;
    if (now) return { text: now.label, done: now.done };
    return r.questionId ? null : { text: r.status, done: r.done };
  };

  return (
    <>
      <div className="el-top">
        <button type="button" className={`${ELDER_OTHER} el-goback`} onClick={onBack}>
          <Chevron />
          {LETTER_BACK}
        </button>
      </div>
      <h1 className="el-days-title" data-head tabIndex={-1}>
        {DAYS_TITLE}
      </h1>
      {notes.map((note) => (
        <p key={note} className="el-days-notes">
          {note}
        </p>
      ))}
      {parts.map((part) => (
        <section key={part.title} data-testid="days-part">
          <h2 className="el-days-part">
            {part.title}
            {/* 앱은 통장을 보지 않는다: 알려 주신 것임을 밝힌다 (3-6) */}
            {part.past && <small>{MONTH_BASIS}</small>}
          </h2>
          <ul className="el-days">
            {part.days.map((d) => (
              <li key={d.d0} data-testid="day">
                <p className="el-row">
                  <b>{formatKoreanMonthDayWeekday(d.d0)}</b>
                  <span>{dayDistance(daysBetween(today, d.d0))}</span>
                </p>
                {d.rows.map((r, i) => {
                  const status = d.d0 < today ? statusOf(r) : null;
                  return (
                    <p key={`${r.name}-${i}`} className="el-row">
                      <span>
                        {r.name}
                        {r.institution && <small>{r.institution}</small>}
                      </span>
                      {status && (
                        <span>
                          {status.done && <Check />}
                          {status.text}
                        </span>
                      )}
                    </p>
                  );
                })}
                {d.ask && (
                  <button
                    type="button"
                    className={`${ELDER_MAIN} el-small`}
                    onClick={() => onOpen(d.ask!)}
                  >
                    {LETTER_OPEN}
                  </button>
                )}
                {d.again.map((l) => (
                  <Again key={l.id} title={l.title} onClick={() => onOpen(l.id)} />
                ))}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {month?.type === "month" && (
        <ul className="el-days el-days-more">
          <li>
            <p className="el-row">
              <b>{month.title}</b>
              <span>{answers[month.key].label}</span>
            </p>
            <Again title={LETTER_WORD} onClick={() => onOpen(month.key)} />
          </li>
        </ul>
      )}
    </>
  );
}

function Again({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button type="button" className={`${ELDER_OTHER} el-small`} onClick={onClick}>
      {letterAgain(title)}
    </button>
  );
}
