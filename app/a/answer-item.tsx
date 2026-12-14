"use client";

import { useState } from "react";
import {
  ANSWER_BUTTONS,
  PAID_THANKS,
  REASON_BUTTONS,
  REASON_QUESTION,
  ANSWER_SENDING,
  answerReadBack,
  SKIP_REASON,
  unknownThanks,
  unpaidThanks,
  type AnswerKind,
  type ReasonCode,
} from "@/lib/messages";
import { ELDER_GAP, ELDER_LINK, ELDER_MAIN, ELDER_OTHER, tapFeedback } from "@/components/elder-ui";
import { answerQuestion } from "./actions";

// 어르신 화면: 물음 하나와 큰 답 버튼 (S12).
// 한 번 답하면 누른 것을 다시 읽어 드리고 고맙다는 말을 돌려주고(onDone) 다음 물음으로 넘어간다 (B 묶음, G2).
// 까닭은 '아직 안 냈어요'에만 묻는다. '모르겠어요'는 바로 끝 (B 묶음).

type Step = { name: "ask" } | { name: "reason" };

export type AnswerDone = { readBack: string; thanks: string };

export function AnswerItem({
  occurrenceId,
  question,
  itemLabel,
  askAgainDate,
  onDone,
}: {
  occurrenceId: string;
  question: string;
  itemLabel: string; // "12월 10일 관리비"
  askAgainDate: string | null;
  onDone: (done: AnswerDone) => void;
}) {
  const [step, setStep] = useState<Step>({ name: "ask" });
  const [sending, setSending] = useState(false);
  // 누른 버튼 (검게 바꾸고 ✓를 붙여 무엇을 눌렀는지 보이게)
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(kind: AnswerKind, reason: ReasonCode | null, pressed: string) {
    tapFeedback();
    setChosen(pressed);
    setSending(true);
    setError(null);
    const result = await answerQuestion(occurrenceId, kind, reason);
    setSending(false);
    if (result.status !== "ok") {
      setChosen(null);
      setError(result.message);
      return;
    }
    const label = ANSWER_BUTTONS.find((b) => b.kind === kind)?.label ?? "";
    onDone({
      readBack: answerReadBack(itemLabel, label),
      thanks:
        kind === "paid"
          ? PAID_THANKS
          : kind === "unknown"
            ? unknownThanks(askAgainDate)
            : unpaidThanks(askAgainDate),
    });
  }

  function press(kind: AnswerKind) {
    if (kind === "unpaid") {
      tapFeedback();
      setStep({ name: "reason" });
    } else send(kind, null, kind);
  }

  return (
    <div data-testid="answer-item" className="flex flex-col gap-3 rounded-lg border-2 p-4">
      <p className="text-2xl leading-snug">{question}</p>

      {step.name === "ask" && (
        <div className={`flex flex-col ${ELDER_GAP}`}>
          {ANSWER_BUTTONS.map((b) => (
            <button
              key={b.kind}
              type="button"
              disabled={sending}
              className={b.kind === "paid" || chosen === b.kind ? ELDER_MAIN : ELDER_OTHER}
              onClick={() => press(b.kind)}
            >
              {chosen === b.kind ? `✓ ${b.label}` : b.label}
            </button>
          ))}
        </div>
      )}

      {step.name === "reason" && (
        <div className={`flex flex-col ${ELDER_GAP}`}>
          <p className="text-2xl font-medium">{REASON_QUESTION}</p>
          {REASON_BUTTONS.map((r) => (
            <button
              key={r.reason}
              type="button"
              disabled={sending}
              className={chosen === r.reason ? ELDER_MAIN : ELDER_OTHER}
              onClick={() => send("unpaid", r.reason, r.reason)}
            >
              {chosen === r.reason ? `✓ ${r.label}` : r.label}
            </button>
          ))}
          <button
            type="button"
            disabled={sending}
            className={ELDER_LINK}
            onClick={() => send("unpaid", null, "skip")}
          >
            {SKIP_REASON}
          </button>
        </div>
      )}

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
