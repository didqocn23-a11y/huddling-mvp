"use client";

import { useState } from "react";
import {
  CALL_119,
  ELDER_NOT_CONNECTED,
  HELP_BUTTON,
  HELP_FAILED,
  HELP_NOT_CONNECTED,
  HELP_SENDING,
  HELP_WHEN,
  helpNotReachedNote,
  helpSentNote,
  type Sender,
} from "@/lib/messages";
import { ELDER_CARD, ELDER_MAIN, ELDER_OTHER, ELDER_QUIET } from "@/components/elder-ui";
import { useAction } from "@/lib/use-action";
import { askHelp } from "./actions";

// 어르신 화면 "도와주세요" (S15). 누르면 발신인께 알리고 119 안내를 보여 드린다.
// 실수로 눌러도 발신인이 '확인함'으로 닫는다.
// 알림이 나간 것을 확인했을 때만 '알렸어요'라고 하고, 실패하면 119 전화를 함께 보인다 (12/29 UX 검토).
// 언제 누르는지 한 줄을 붙이고, 답 버튼보다 덜 눈에 띄게 둔다. 숨기지는 않는다 (G14, 가이드라인 4-1).
export function HelpButton({ sender }: { sender: Sender }) {
  const [done, setDone] = useState<"reached" | "unsure" | null>(null);
  const { busy: sending, error, run } = useAction();

  async function press() {
    const result = await run(askHelp);
    if (result.status === "ok") setDone(result.reached ? "reached" : "unsure");
  }

  if (done) {
    return (
      <div className={ELDER_CARD}>
        <p role="status" data-testid="help-sent" className="text-2xl font-bold">
          {done === "reached" ? helpSentNote(sender) : helpNotReachedNote(sender)}
        </p>
        <a href="tel:119" className={ELDER_MAIN}>
          {CALL_119}
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 text-xl">
      <p>{HELP_WHEN}</p>
      <button
        type="button"
        disabled={sending}
        onClick={press}
        className={ELDER_QUIET}
      >
        {HELP_BUTTON}
      </button>
      {sending && (
        <p role="status" data-testid="help-sending" className="text-xl font-medium">
          {HELP_SENDING}
        </p>
      )}
      {error && (
        <div className={`${ELDER_CARD} mt-3`}>
          <p role="alert" data-testid="help-failed" className="text-xl font-medium">
            {error === ELDER_NOT_CONNECTED ? HELP_NOT_CONNECTED : HELP_FAILED}
          </p>
          <a href="tel:119" className={ELDER_OTHER}>
            {CALL_119}
          </a>
        </div>
      )}
    </div>
  );
}
