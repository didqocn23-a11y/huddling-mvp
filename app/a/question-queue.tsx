"use client";

import { useState } from "react";
import { ALL_ANSWERED, questionProgress } from "@/lib/messages";
import { ELDER_NOTE } from "@/components/elder-ui";
import { AnswerItem } from "./answer-item";

// 물음이 여럿이면 한 번에 하나씩 보여 드린다 (B 묶음, 세 역할 검토).
// 답하시면 고맙다는 말 아래에 다음 물음이 나온다. 다 답하시면 '오늘은 다 됐어요'.

export type QueueQuestion = {
  occurrenceId: string;
  question: string;
  askAgainDate: string | null;
};

export function QuestionQueue({ questions }: { questions: QueueQuestion[] }) {
  const [index, setIndex] = useState(0);
  const [thanks, setThanks] = useState<string | null>(null);
  const current = questions[index];

  return (
    <div className="flex flex-col gap-4">
      {thanks && (
        <p role="status" data-testid="answer-thanks" className={`${ELDER_NOTE} font-bold`}>
          {thanks}
        </p>
      )}
      {current ? (
        <>
          {questions.length > 1 && (
            <p data-testid="question-progress" className="text-lg">
              {questionProgress(index, questions.length)}
            </p>
          )}
          <AnswerItem
            key={current.occurrenceId}
            occurrenceId={current.occurrenceId}
            question={current.question}
            askAgainDate={current.askAgainDate}
            onDone={(text) => {
              setThanks(text);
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
