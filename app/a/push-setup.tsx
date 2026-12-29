"use client";

import { ELDER_MAIN, ELDER_NOTE } from "@/components/elder-ui";
import {
  PUSH_BUTTON,
  PUSH_DENIED,
  PUSH_OFF_TOLD,
  PUSH_FAILED,
  PUSH_HOW,
  PUSH_ON,
  PUSH_UNSUPPORTED,
  PUSH_WORKING,
} from "@/lib/messages";
import {
  forgetSavedPush,
  usePushSetup,
  type SaveResult,
} from "@/lib/use-push-setup";
import { useEffect } from "react";
import { reportPushOff, savePushSubscription } from "./actions";

// 어르신 화면의 "알림 받기" (S10 · decisions D20·D23). 글씨와 버튼을 크게.
// 알림 프로그램은 public/sw.js. 알림을 누르면 이 화면(/a)이 열린다.

async function save(
  sub: Parameters<typeof savePushSubscription>[0],
): Promise<SaveResult> {
  const result = await savePushSubscription(sub);
  if (result === "ok") return "ok";
  if (result === "not_connected") return "reload"; // 연결이 끊긴 기기 → 코드 넣는 화면으로
  return "error";
}

export function PushSetup() {
  const { state, turnOn } = usePushSetup("/sw.js", "/a", save);

  // 알림을 받을 수 없는 휴대폰이면 발신인이 먼저 알 수 있게 알린다 (G7). 실패해도 화면은 그대로.
  useEffect(() => {
    if (state === "denied" || state === "unsupported") {
      // 끊겼다고 알렸으니, 다시 켜지면 하루 건너뛰기 없이 꼭 다시 저장하게 (12/24 개발자 검토)
      forgetSavedPush("/a");
      reportPushOff(state).catch(() => {});
    }
  }, [state]);

  if (state === "checking") return null;

  if (state === "on") {
    return (
      // 이미 켜져 있으면 한 줄로 접는다 (B 묶음)
      <p role="status" data-testid="push-on" className="order-last px-5 pt-4 text-xl">
        {PUSH_ON}
      </p>
    );
  }

  if (state === "denied" || state === "unsupported") {
    return (
      <p
        role="alert"
        data-testid="push-off"
        className={`${ELDER_NOTE} px-5 pt-6 font-bold`}
      >
        {state === "denied" ? PUSH_DENIED : PUSH_UNSUPPORTED} {PUSH_OFF_TOLD}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3 px-4 pt-6">
      <button
        type="button"
        onClick={turnOn}
        disabled={state === "working"}
        className={ELDER_MAIN}
      >
        {state === "working" ? PUSH_WORKING : PUSH_BUTTON}
      </button>
      {state === "error" ? (
        <p role="alert" className="text-2xl font-medium">
          {PUSH_FAILED}
        </p>
      ) : (
        <p className="px-1 text-xl leading-snug">{PUSH_HOW}</p>
      )}
    </div>
  );
}
