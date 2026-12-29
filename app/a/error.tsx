"use client";

import { useEffect } from "react";
import { ELDER_CARD, ELDER_MAIN, ELDER_OTHER } from "@/components/elder-ui";
import {
  CALL_119,
  CALL_119_IF_URGENT,
  ELDER_SCREEN_FAILED,
  ELDER_TRY_LATER,
  RELOAD_BUTTON,
} from "@/lib/messages";

// 어르신 화면을 그리다 예상하지 못한 오류가 났을 때 (12/29). 전에는 영어 화면이 나왔다.
export default function ElderError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className={`mx-auto w-full max-w-md px-5 py-6 ${ELDER_CARD}`}>
      <div role="alert" className="text-2xl font-medium">
        <p>{ELDER_SCREEN_FAILED}</p>
        <p>{ELDER_TRY_LATER}</p>
      </div>
      <button type="button" className={ELDER_MAIN} onClick={() => retry()}>
        {RELOAD_BUTTON}
      </button>
      <p className="mt-6 text-xl">{CALL_119_IF_URGENT}</p>
      <a href="tel:119" className={ELDER_OTHER}>
        {CALL_119}
      </a>
    </main>
  );
}
