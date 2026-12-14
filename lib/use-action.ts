"use client";

import { useState } from "react";
import { CONNECTION_LOST } from "./messages";

// 버튼 누르기 → 기다림 → 실패면 오류 글 (12/15 중복 정리).
// 어르신 답·되돌리기·도와주세요·그만 받기, 발신인 '도와주세요' 카드가 같이 쓴다.
// run은 서버 함수의 결과를 그대로 돌려준다. 성공했을 때 할 일은 부른 쪽이 정한다.
// 인터넷이 끊겨 서버에 닿지 못하면(함수가 던지면) '실패'로 돌려준다.
// 그래야 누른 버튼에 ✓가 남아 '됐다'고 잘못 보이지 않는다 (12/15 검수, 가이드라인 2-3).

type Result = { status: string; message?: string };

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<R extends Result>(action: () => Promise<R>): Promise<R> {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result.status === "error") setError(result.message ?? null);
      return result;
    } catch (thrown) {
      console.error("action failed", thrown);
      setError(CONNECTION_LOST);
      return { status: "error", message: CONNECTION_LOST } as R;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, run, clearError: () => setError(null) };
}
