"use client";

import { useState } from "react";
import {
  ALL_ANSWERED,
  questionProgress,
  UNDO_BUTTON,
  UNDO_DONE,
  type Sender,
} from "@/lib/messages";
import { ELDER_DONE, ELDER_NOTE, ELDER_OTHER, tapFeedback } from "@/components/elder-ui";
import { AnswerItem, type AnswerDone } from "./answer-item";
import { useAction } from "@/lib/use-action";
import { undoAnswer, undoMonthAnswer } from "./actions";
import { MonthCheckItem } from "./month-check-item";

// 물음이 여럿이면 한 번에 하나씩 보여 드린다 (B 묶음, 세 역할 검토).
// 답하시면 누른 것을 다시 읽어 드리고(G2) '잘못 눌렀어요'를 둔다(G1). 그 아래에 다음 물음이 나온다.
// 되돌리시면 그 물음으로 돌아가 다시 고르신다. 다 답하시면 '오늘은 다 됐어요'.

export type QueueQuestion =
  | {
      type: "occurrence";
      occurrenceId: string;
      question: string;
      itemLabel: string;
      askAgainDate: string | null;
    }
  // S20 마지막 날 물음. 늘 맨 끝 (어제 일을 먼저 여쭙는다, 12/16 UX 검토)
  | { type: "month"; checkId: string; question: string; sender: Sender };

const keyOf = (q: QueueQuestion) =>
  q.type === "month" ? q.checkId : q.occurrenceId;

type Last = AnswerDone & { index: number };

// skipReason: 가족 모드면 '아직 안 나갔어요' 뒤 까닭을 묻지 않는다 (자녀가 전화로 듣는다, D35 2단계)
export function QuestionQueue({
  questions,
  skipReason = false,
}: {
  questions: QueueQuestion[];
  skipReason?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [last, setLast] = useState<Last | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { busy: undoing, error: undoError, run, clearError } = useAction();
  const current = questions[index];

  function onDone(done: AnswerDone) {
    setLast({ ...done, index });
    setNote(null);
    clearError();
    setIndex((i) => i + 1);
  }

  async function undo() {
    if (!last) return;
    tapFeedback();
    const q = questions[last.index];
    const result = await run(() =>
      q.type === "month"
        ? undoMonthAnswer(q.checkId)
        : undoAnswer(q.occurrenceId),
    );
    if (result.status !== "ok") return;
    setIndex(last.index);
    setLast(null);
    setNote(UNDO_DONE);
  }

  return (
    <div className="flex flex-col gap-4">
      {note && (
        <p
          role="status"
          data-testid="undo-done"
          className={`${ELDER_NOTE} font-bold`}
        >
          {note}
        </p>
      )}
      {last && (
        <div
          data-testid="answer-thanks"
          className={`${ELDER_DONE} flex flex-col gap-3`}
        >
          <p role="status" className="font-bold">
            ✓ {last.readBack}
          </p>
          <p>{last.thanks}</p>
          <button
            type="button"
            disabled={undoing}
            onClick={undo}
            className={ELDER_OTHER}
            data-testid="undo-button"
          >
            {UNDO_BUTTON}
          </button>
          {undoError && (
            <p role="alert" className="font-medium">
              {undoError}
            </p>
          )}
        </div>
      )}
      {current ? (
        <>
          {questions.length > 1 && (
            <p data-testid="question-progress" className="text-xl font-medium">
              {questionProgress(index, questions.length)}
            </p>
          )}
          {current.type === "month" ? (
            <MonthCheckItem
              key={`${current.checkId}-${note ?? ""}`}
              checkId={current.checkId}
              question={current.question}
              sender={current.sender}
              onDone={onDone}
            />
          ) : (
            <AnswerItem
              key={`${keyOf(current)}-${note ?? ""}`}
              occurrenceId={current.occurrenceId}
              question={current.question}
              itemLabel={current.itemLabel}
              askAgainDate={current.askAgainDate}
              skipReason={skipReason}
              onDone={onDone}
            />
          )}
        </>
      ) : (
        <p data-testid="all-answered" className={ELDER_NOTE}>
          {ALL_ANSWERED}
        </p>
      )}
    </div>
  );
}
