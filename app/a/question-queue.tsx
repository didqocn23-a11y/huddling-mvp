"use client";

import { useState } from "react";
import { ALL_ANSWERED, questionProgress, UNDO_BUTTON, UNDO_DONE } from "@/lib/messages";
import { ELDER_NOTE, ELDER_OTHER, tapFeedback } from "@/components/elder-ui";
import { AnswerItem, type AnswerDone } from "./answer-item";
import { undoAnswer } from "./actions";

// 물음이 여럿이면 한 번에 하나씩 보여 드린다 (B 묶음, 세 역할 검토).
// 답하시면 누른 것을 다시 읽어 드리고(G2) '잘못 눌렀어요'를 둔다(G1). 그 아래에 다음 물음이 나온다.
// 되돌리시면 그 물음으로 돌아가 다시 고르신다. 다 답하시면 '오늘은 다 됐어요'.

export type QueueQuestion = {
  occurrenceId: string;
  question: string;
  itemLabel: string;
  askAgainDate: string | null;
};

type Last = AnswerDone & { index: number };

export function QuestionQueue({ questions }: { questions: QueueQuestion[] }) {
  const [index, setIndex] = useState(0);
  const [last, setLast] = useState<Last | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const current = questions[index];

  async function undo() {
    if (!last) return;
    tapFeedback();
    setUndoing(true);
    setUndoError(null);
    const result = await undoAnswer(questions[last.index].occurrenceId);
    setUndoing(false);
    if (result.status !== "ok") {
      setUndoError(result.message);
      return;
    }
    setIndex(last.index);
    setLast(null);
    setNote(UNDO_DONE);
  }

  return (
    <div className="flex flex-col gap-4">
      {note && (
        <p role="status" data-testid="undo-done" className={`${ELDER_NOTE} font-bold`}>
          {note}
        </p>
      )}
      {last && (
        <div data-testid="answer-thanks" className={`${ELDER_NOTE} flex flex-col gap-3`}>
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
          <AnswerItem
            key={`${current.occurrenceId}-${note ?? ""}`}
            occurrenceId={current.occurrenceId}
            question={current.question}
            itemLabel={current.itemLabel}
            askAgainDate={current.askAgainDate}
            onDone={(done) => {
              setLast({ ...done, index });
              setNote(null);
              setUndoError(null);
              setIndex((i) => i + 1);
            }}
          />
        </>
      ) : (
        <p data-testid="all-answered" className={ELDER_NOTE}>
          {ALL_ANSWERED}
        </p>
      )}
    </div>
  );
}
