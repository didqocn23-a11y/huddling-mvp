"use client";

import { useState } from "react";
import {
  ANSWER_SENDING,
  MONTH_END_BUTTONS,
  MONTH_END_ITEM_LABEL,
  MONTH_END_LINK_WARN,
  answerReadBack,
  monthEndThanks,
  type MonthAnswer,
  type Sender,
} from "@/lib/messages";
import {
  ELDER_GAP,
  ELDER_CARD,
  ELDER_CHOSEN,
  ELDER_MAIN,
  ELDER_OTHER,
  tapFeedback,
} from "@/components/elder-ui";
import { useAction } from "@/lib/use-action";
import { useTapGuard } from "@/lib/use-tap-guard";
import { answerMonthCheck } from "./actions";
import type { AnswerDone } from "./answer-item";

// S20 매달 마지막 날 물음 (D11·D30, 12/16 UX 검토). 다른 물음과 같은 모양·같은 자리의 버튼 셋.
// 지금 눈앞의 우편함·문자를 보시게 한다 (2-1, G8). 링크는 누르지 마시라고 한 줄 (2-10).
export function MonthCheckItem({
  checkId,
  question,
  sender,
  onDone,
}: {
  checkId: string;
  question: string;
  sender: Sender;
  onDone: (done: AnswerDone) => void;
}) {
  const { busy: sending, error, run } = useAction();
  const [chosen, setChosen] = useState<MonthAnswer | null>(null);
  const tooSoon = useTapGuard(checkId);

  async function send(answer: MonthAnswer, label: string) {
    if (tooSoon()) return;
    tapFeedback();
    setChosen(answer);
    const result = await run(() => answerMonthCheck(checkId, answer));
    if (result.status !== "ok") {
      setChosen(null);
      return;
    }
    onDone({
      readBack: answerReadBack(MONTH_END_ITEM_LABEL, label),
      thanks: monthEndThanks(answer, sender),
    });
  }

  return (
    <div
      data-testid="month-check"
      className={ELDER_CARD}
    >
      <p className="text-2xl leading-snug">{question}</p>
      <p className="text-xl font-medium">{MONTH_END_LINK_WARN}</p>
      <div className={`flex flex-col ${ELDER_GAP}`}>
        {MONTH_END_BUTTONS.map((b, i) => (
          <button
            key={b.answer}
            type="button"
            disabled={sending}
            className={
              chosen === b.answer
                ? ELDER_CHOSEN
                : i === 0
                  ? ELDER_MAIN
                  : ELDER_OTHER
            }
            onClick={() => send(b.answer, b.label)}
          >
            {chosen === b.answer ? `✓ ${b.label}` : b.label}
          </button>
        ))}
      </div>
      {sending && (
        <p role="status" className="text-2xl font-medium">
          {ANSWER_SENDING}
        </p>
      )}
      {error && (
        <p role="alert" className="text-2xl font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
