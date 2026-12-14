"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  STOP_ALL,
  STOP_BUTTON,
  STOP_CANCEL,
  STOP_MONTH,
  STOP_QUESTION,
} from "@/lib/messages";
import { stopAlerts } from "./actions";

// 어르신 화면 맨 아래 "이제 그만 받을래요" (S14). 되묻기는 한 번뿐 (지킬 것 3).
// 고르시면 화면을 새로 그려서 '쉬어요'·'멈췄어요' 안내가 보이게 한다.

const BIG = "rounded-lg px-4 py-4 text-xl font-bold disabled:opacity-50";

export function StopSection() {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(mode: "month" | "all") {
    setSending(true);
    setError(null);
    const result = await stopAlerts(mode);
    setSending(false);
    if (result.status === "ok") {
      setAsking(false);
      router.refresh();
    } else {
      setError(result.message);
    }
  }

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="self-start text-lg text-gray-600 underline"
      >
        {STOP_BUTTON}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border-2 border-gray-400 p-4">
      <p className="text-2xl font-bold">{STOP_QUESTION}</p>
      <button
        type="button"
        disabled={sending}
        onClick={() => choose("month")}
        className={`${BIG} border-2 border-gray-500 bg-white`}
      >
        {STOP_MONTH}
      </button>
      <button
        type="button"
        disabled={sending}
        onClick={() => choose("all")}
        className={`${BIG} border-2 border-gray-500 bg-white`}
      >
        {STOP_ALL}
      </button>
      <button
        type="button"
        disabled={sending}
        onClick={() => setAsking(false)}
        className={`${BIG} bg-green-700 text-white`}
      >
        {STOP_CANCEL}
      </button>
      {error && (
        <p role="alert" className="text-xl font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
