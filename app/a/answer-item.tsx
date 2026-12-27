"use client";

import { useState } from "react";
import { useTapGuard } from "@/lib/use-tap-guard";
import {
  ANSWER_BUTTONS,
  PAID_THANKS,
  REASON_CHOICES,
  REASON_QUESTION,
  ANSWER_SENDING,
  answerReadBack,
  SKIP_REASON,
  UNDO_BUTTON,
  pressedNote,
  unknownThanks,
  unpaidThanks,
  type AnswerKind,
  type ReasonCode,
} from "@/lib/messages";
import {
  ELDER_GAP,
  ELDER_LINK,
  ELDER_CARD,
  ELDER_CHOSEN,
  ELDER_DONE,
  ELDER_MAIN,
  ELDER_OTHER,
  tapFeedback,
} from "@/components/elder-ui";
import { useAction } from "@/lib/use-action";
import { answerQuestion } from "./actions";

// 어르신 화면: 물음 하나와 큰 답 버튼 (S12).
// 한 번 답하면 누른 것을 다시 읽어 드리고 고맙다는 말을 돌려주고(onDone) 다음 물음으로 넘어간다 (B 묶음, G2).
// 까닭은 '아직 안 냈어요'에만 묻는다. '모르겠어요'는 바로 끝 (B 묶음).
// 12/16 잘못 눌림 일(UX 검토): 까닭 화면 맨 위에 누른 것과 [잘못 눌렀어요](저장 없이 처음으로),
// 화면이 뜬 직후·단계가 바뀐 직후 잠깐은 누름을 받지 않는다 (알림을 열 때 닿는 손가락) [가정: 0.5초].

type Step = { name: "ask" } | { name: "reason" };

const UNPAID_LABEL =
  ANSWER_BUTTONS.find((b) => b.kind === "unpaid")?.label ?? "";

export type AnswerDone = { readBack: string; thanks: string };

export function AnswerItem({
  occurrenceId,
  question,
  itemLabel,
  askAgainDate,
  skipReason = false,
  onDone,
}: {
  occurrenceId: string;
  question: string;
  itemLabel: string; // "12월 10일 관리비"
  askAgainDate: string | null;
  skipReason?: boolean; // 가족 모드: 까닭을 묻지 않고 바로 저장 (D35 2단계)
  onDone: (done: AnswerDone) => void;
}) {
  const [step, setStep] = useState<Step>({ name: "ask" });
  const { busy: sending, error, run } = useAction();
  // 누른 버튼 (검게 바꾸고 ✓를 붙여 무엇을 눌렀는지 보이게)
  const [chosen, setChosen] = useState<string | null>(null);
  const tooSoon = useTapGuard(step);

  async function send(
    kind: AnswerKind,
    reason: ReasonCode | null,
    pressed: string,
  ) {
    if (tooSoon()) return;
    tapFeedback();
    setChosen(pressed);
    const result = await run(() => answerQuestion(occurrenceId, kind, reason));
    if (result.status !== "ok") {
      setChosen(null);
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
    if (tooSoon()) return;
    if (kind === "unpaid" && !skipReason) {
      tapFeedback();
      setStep({ name: "reason" });
    } else send(kind, null, kind);
  }

  return (
    <div
      data-testid="answer-item"
      className={ELDER_CARD}
    >
      <p className="text-2xl leading-snug">{question}</p>

      {step.name === "ask" && (
        <div className={`flex flex-col ${ELDER_GAP}`}>
          {ANSWER_BUTTONS.map((b) => (
            <button
              key={b.kind}
              type="button"
              disabled={sending}
              className={
                chosen === b.kind
                  ? ELDER_CHOSEN
                  : b.kind === "paid"
                    ? ELDER_MAIN
                    : ELDER_OTHER
              }
              onClick={() => press(b.kind)}
            >
              {chosen === b.kind ? `✓ ${b.label}` : b.label}
            </button>
          ))}
        </div>
      )}

      {step.name === "reason" && (
        <div className={`flex flex-col ${ELDER_GAP}`}>
          <p data-testid="pressed-note" className={`${ELDER_DONE} font-bold`}>
            {pressedNote(UNPAID_LABEL)}
          </p>
          <button
            type="button"
            disabled={sending}
            className={ELDER_OTHER}
            data-testid="reason-back"
            onClick={() => {
              if (tooSoon()) return;
              tapFeedback();
              setStep({ name: "ask" });
            }}
          >
            {UNDO_BUTTON}
          </button>
          <p className="text-2xl font-medium">{REASON_QUESTION}</p>
          {REASON_CHOICES.map((r) => (
            <button
              key={r.reason}
              type="button"
              disabled={sending}
              className={chosen === r.reason ? ELDER_CHOSEN : ELDER_OTHER}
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
