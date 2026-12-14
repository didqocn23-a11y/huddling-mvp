"use client";

import { useState } from "react";
import {
  ANSWER_BUTTONS,
  PAID_THANKS,
  REASON_BUTTONS,
  REASON_QUESTION,
  SKIP_REASON,
  unpaidThanks,
  type AnswerKind,
  type ReasonCode,
} from "@/lib/messages";
import { answerQuestion } from "./actions";

// 어르신 화면: 물음 하나와 큰 답 버튼 (S12). 글씨와 버튼을 크게.
// 한 번 답하면 고맙다는 말만 남는다. 바꾸는 버튼은 두지 않는다 (12/14 사용자 결정).

const BIG = "rounded-lg px-4 py-5 text-2xl font-bold disabled:opacity-50";
const MAIN = `${BIG} bg-green-700 text-white`;
const OTHER = `${BIG} border-2 border-gray-500 bg-white text-gray-900`;

type Step =
  | { name: "ask" }
  | { name: "reason"; kind: AnswerKind }
  | { name: "done"; text: string };

export function AnswerItem({
  occurrenceId,
  question,
  askAgainDate,
}: {
  occurrenceId: string;
  question: string;
  askAgainDate: string | null;
}) {
  const [step, setStep] = useState<Step>({ name: "ask" });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(kind: AnswerKind, reason: ReasonCode | null) {
    setSending(true);
    setError(null);
    const result = await answerQuestion(occurrenceId, kind, reason);
    setSending(false);
    if (result.status === "ok") {
      setStep({ name: "done", text: kind === "paid" ? PAID_THANKS : unpaidThanks(askAgainDate) });
    } else {
      setError(result.message);
    }
  }

  return (
    <div data-testid="answer-item" className="flex flex-col gap-3 rounded-lg border-2 border-gray-300 p-4">
      <p className="text-2xl leading-snug">{question}</p>

      {step.name === "ask" && (
        <div className="flex flex-col gap-3">
          {ANSWER_BUTTONS.map((b) => (
            <button
              key={b.kind}
              type="button"
              disabled={sending}
              className={b.kind === "paid" ? MAIN : OTHER}
              onClick={() => (b.kind === "paid" ? send("paid", null) : setStep({ name: "reason", kind: b.kind }))}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}

      {step.name === "reason" && (
        <div className="flex flex-col gap-3">
          <p className="text-2xl font-medium">{REASON_QUESTION}</p>
          {REASON_BUTTONS.map((r) => (
            <button
              key={r.reason}
              type="button"
              disabled={sending}
              className={OTHER}
              onClick={() => send(step.kind, r.reason)}
            >
              {r.label}
            </button>
          ))}
          <button
            type="button"
            disabled={sending}
            className="px-4 py-3 text-xl text-gray-700 underline disabled:opacity-50"
            onClick={() => send(step.kind, null)}
          >
            {SKIP_REASON}
          </button>
        </div>
      )}

      {step.name === "done" && (
        <p
          role="status"
          data-testid="answer-thanks"
          className="rounded-lg border-2 border-green-700 bg-green-50 p-4 text-2xl font-bold leading-snug text-green-900"
        >
          {step.text}
        </p>
      )}

      {error && (
        <p role="alert" className="text-2xl font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
