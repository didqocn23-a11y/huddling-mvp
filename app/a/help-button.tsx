"use client";

import { useState } from "react";
import { CALL_119, HELP_BUTTON, helpSentNote } from "@/lib/messages";
import { askHelp } from "./actions";

// 어르신 화면 "도와주세요" (S15). 누르면 발신인께 알리고 119 안내를 보여 드린다.
// 실수로 눌러도 발신인이 '확인함'으로 닫는다.
export function HelpButton({ senderLabel }: { senderLabel: string | null }) {
  const [done, setDone] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function press() {
    setSending(true);
    setError(null);
    const result = await askHelp();
    setSending(false);
    if (result.status === "ok") setDone(true);
    else setError(result.message);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border-2 border-red-700 bg-red-50 p-4">
        <p role="status" data-testid="help-sent" className="text-2xl font-bold text-red-900">
          {helpSentNote(senderLabel)}
        </p>
        <a
          href="tel:119"
          className="rounded-lg bg-red-700 px-4 py-5 text-center text-2xl font-bold text-white"
        >
          {CALL_119}
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={sending}
        onClick={press}
        className="rounded-lg border-2 border-red-700 bg-white px-4 py-5 text-2xl font-bold text-red-800 disabled:opacity-50"
      >
        {HELP_BUTTON}
      </button>
      {error && (
        <p role="alert" className="text-xl font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
