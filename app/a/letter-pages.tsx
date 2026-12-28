"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { Check, Chevron, ELDER_OTHER } from "@/components/elder-ui";
import { formatKoreanMonthDay } from "@/lib/dates";
import { isCardName, questionIds, type Letter, type LetterQuestion } from "@/lib/letters";
import {
  ANSWER_BUTTONS,
  dayDistance,
  LETTER_ACCOUNT,
  LETTER_ASK,
  LETTER_BAR,
  LETTER_CARD,
  LETTER_CLOSE,
  LETTER_PREV_TAB,
  LETTER_REASON_ASK,
  letterBar,
  letterNth,
  letterTo,
  MONTH_END_LINK_WARN,
  MONTH_LETTER_LOOK,
  monthLetterAsk,
} from "@/lib/messages";
import { daysBetween } from "@/lib/schedule";

// 편지 한 통. 안에 물음이 여럿이면 한 장씩 넘긴다. 옆 장은 있다는 것만 살짝 보인다.

// done: 돈이 나갔다고 하신 것. 목록에서는 이것에만 ✓를 붙인다
export type Answered = { label: string; note: string | null; done: boolean };

const UNPAID = ANSWER_BUTTONS.find((b) => b.kind === "unpaid")!.label;

export function LetterPages({
  letter,
  tone,
  today,
  callName,
  current,
  answers,
  reasonFor,
  closing,
  showClose,
  onPage,
  onClose,
  isLocked,
}: {
  letter: Letter;
  tone: string;
  today: string;
  callName: string;
  current: string;
  answers: Record<string, Answered>;
  reasonFor: string | null;
  closing: string[]; // 마지막 답 뒤에 덧붙일 글
  showClose: boolean; // 다 답하시면 아래의 큰 '편지 닫기'만 남긴다
  onPage: (id: string) => void;
  onClose: () => void;
  isLocked: () => boolean;
}) {
  const ids = questionIds(letter);
  const index = ids.indexOf(current);
  const many = ids.length > 1;
  const car = useRef<HTMLDivElement>(null);
  const turning = useRef(false);
  const first = useRef(true);

  // 지금 물음의 장으로 넘긴다. 처음 열 때는 움직이지 않고 바로
  useLayoutEffect(() => {
    const el = car.current;
    const page = el?.children[index] as HTMLElement | undefined;
    if (!el || !page || !many) return;
    const left = page.offsetLeft - 12;
    const smooth =
      !first.current && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    first.current = false;
    if (Math.abs(el.scrollLeft - left) < 2) return;
    turning.current = true;
    el.scrollTo({ left, behavior: smooth ? "smooth" : "instant" });
    const t = setTimeout(() => (turning.current = false), smooth ? 800 : 150);
    return () => clearTimeout(t);
  }, [index, many]);

  // 손가락으로 넘기셨을 때
  useEffect(() => {
    const el = car.current;
    if (!el || !many) return;
    const onScroll = () => {
      if (turning.current) return;
      const at = [...el.children].reduce(
        (best, page, i) =>
          Math.abs((page as HTMLElement).offsetLeft - 12 - el.scrollLeft) <
          Math.abs((el.children[best] as HTMLElement).offsetLeft - 12 - el.scrollLeft)
            ? i
            : best,
        0,
      );
      if (ids[at] !== current) onPage(ids[at]);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  });

  const previous = !reasonFor && index > 0 ? ids[index - 1] : null;
  return (
    <>
      <div className="el-top el-tabs">
        <button
          type="button"
          className={`${ELDER_OTHER} el-tab`}
          disabled={!previous}
          onClick={() => {
            if (previous && !isLocked()) onPage(previous);
          }}
        >
          <Chevron />
          {LETTER_PREV_TAB}
        </button>
        <button
          type="button"
          className={`${ELDER_OTHER} el-tab`}
          disabled={!showClose}
          onClick={onClose}
          data-testid="letter-close"
        >
          {LETTER_CLOSE}
        </button>
      </div>
      <div
        ref={car}
        className="el-car"
        data-many={many ? "" : undefined}
        data-still={reasonFor ? "" : undefined}
      >
        {ids.map((id, i) => (
          <div
            key={id}
            className="el-slide"
            data-cur={id === current ? "" : undefined}
            aria-hidden={id !== current}
          >
            <div className={`el-sheet ${tone}`} data-testid={id === current ? "letter" : undefined}>
              <div className="el-paper">
                <div className="el-bar">
                  <span>{many ? letterBar(letter.title) : LETTER_BAR}</span>
                  <span>{many ? letterNth(i, ids.length) : letterTo(callName)}</span>
                </div>
                {letter.type === "month" ? (
                  <MonthPage
                    title={letter.title}
                    itemNames={letter.itemNames}
                    answer={answers[id]}
                    closing={closing}
                    head={id === current}
                  />
                ) : (
                  <MoneyPage
                    question={letter.questions[i]}
                    today={today}
                    answer={answers[id]}
                    why={reasonFor === id}
                    closing={closing}
                    head={id === current}
                  />
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Name({ children, head }: { children: string; head: boolean }) {
  return (
    <h1 className="el-name" data-head={head ? "" : undefined} tabIndex={-1}>
      {children}
    </h1>
  );
}

function AnswerText({ label, lines }: { label: string; lines: string[] }) {
  return (
    <div role="status" data-testid="answer-done">
      <p className="el-ask">
        <Check />
        {label}
      </p>
      {lines.length > 0 && (
        <div className="el-note">
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
    </div>
  );
}

function MoneyPage({
  question: q,
  today,
  answer,
  why,
  closing,
  head,
}: {
  question: LetterQuestion;
  today: string;
  answer?: Answered;
  why: boolean;
  closing: string[];
  head: boolean;
}) {
  if (answer) {
    // 다시 여쭐 날이 있으면 '다 하셨어요'는 빼고 짧게
    const lines = answer.note ? [answer.note, ...closing.slice(1)] : closing;
    return (
      <>
        <Name head={head}>{q.name}</Name>
        <AnswerText label={answer.label} lines={lines} />
      </>
    );
  }
  if (why) {
    return (
      <>
        <Name head={head}>{q.name}</Name>
        <p className="el-note" data-testid="pressed-note">
          <Check />
          {UNPAID}
        </p>
        <p className="el-ask">{LETTER_REASON_ASK}</p>
      </>
    );
  }
  const from = q.institution.trim();
  const card = q.kind === "card" || isCardName(from);
  return (
    <>
      <Name head={head}>{q.name}</Name>
      <div className="el-table" data-one={from && from.length <= 6 ? undefined : ""}>
        <div className="el-cell">
          <span className="el-label">{dayDistance(daysBetween(today, q.d0))}</span>
          <span className="el-value" data-big="">
            {formatKoreanMonthDay(q.d0)}
          </span>
        </div>
        {from && (
          <div className="el-cell">
            <span className="el-label">{card ? LETTER_CARD : LETTER_ACCOUNT}</span>
            <span className="el-value">{from}</span>
          </div>
        )}
      </div>
      <p className="el-ask" data-testid="letter-ask">
        {LETTER_ASK}
      </p>
    </>
  );
}

// 매달 마지막 날 (S20). 지금 눈앞의 우편함과 문자를 보시게 한다. 링크는 누르지 마시라고 한 줄 (2-10)
function MonthPage({
  title,
  itemNames,
  answer,
  closing,
  head,
}: {
  title: string;
  itemNames: string | null;
  answer?: Answered;
  closing: string[];
  head: boolean;
}) {
  return (
    <>
      <Name head={head}>{title}</Name>
      {answer ? (
        <AnswerText label={answer.label} lines={[...(answer.note ? [answer.note] : []), ...closing.slice(1)]} />
      ) : (
        <>
          <p className="el-note">
            {MONTH_LETTER_LOOK} {MONTH_END_LINK_WARN}
          </p>
          <p className="el-ask" data-long="" data-testid="letter-ask">
            {monthLetterAsk(itemNames)}
          </p>
        </>
      )}
    </>
  );
}
