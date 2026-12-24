"use client";

import { useState } from "react";
import {
  CALL_119,
  HELP_BUTTON,
  HELP_WHEN,
  helpSentNote,
  type Sender,
} from "@/lib/messages";
import { ELDER_MAIN, ELDER_QUIET } from "@/components/elder-ui";
import { useAction } from "@/lib/use-action";
import { askHelp } from "./actions";

// 어르신 화면 "도와주세요" (S15). 누르면 발신인께 알리고 119 안내를 보여 드린다.
// 실수로 눌러도 발신인이 '확인함'으로 닫는다.
// 언제 누르는지 한 줄을 붙이고, 답 버튼보다 덜 눈에 띄게 둔다. 숨기지는 않는다 (G14, 가이드라인 4-1).
export function HelpButton({ sender }: { sender: Sender }) {
  const [done, setDone] = useState(false);
  const { busy: sending, error, run } = useAction();

  async function press() {
    const result = await run(askHelp);
    if (result.status === "ok") setDone(true);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border-2 p-4">
        <p role="status" data-testid="help-sent" className="text-2xl font-bold">
          {helpSentNote(sender)}
        </p>
        <a href="tel:119" className={`${ELDER_MAIN} text-center`}>
          {CALL_119}
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xl">{HELP_WHEN}</p>
      <button
        type="button"
        disabled={sending}
        onClick={press}
        className={ELDER_QUIET}
      >
        {HELP_BUTTON}
      </button>
      {error && (
        <p role="alert" className="text-xl font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
