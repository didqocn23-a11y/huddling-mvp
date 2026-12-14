"use client";

import { ELDER_MAIN, ELDER_NOTE } from "@/components/elder-ui";
import { usePushSetup, type SaveResult } from "@/lib/use-push-setup";
import { savePushSubscription } from "./actions";

// 어르신 화면의 "알림 받기" (S10 · decisions D20·D23). 글씨와 버튼을 크게.
// 알림 프로그램은 public/sw.js. 알림을 누르면 이 화면(/a)이 열린다.

const HELPER = "통장안부를 함께 챙겨 드리는 분께 도움을 청해 주세요.";

async function save(sub: Parameters<typeof savePushSubscription>[0]): Promise<SaveResult> {
  const result = await savePushSubscription(sub);
  if (result === "ok") return "ok";
  if (result === "not_connected") return "reload"; // 연결이 끊긴 기기 → 코드 넣는 화면으로
  return "error";
}

export function PushSetup() {
  const { state, turnOn } = usePushSetup("/sw.js", "/a", save);

  if (state === "checking") return null;

  if (state === "on") {
    return (
      // 이미 켜져 있으면 한 줄로 접는다 (B 묶음)
      <p role="status" data-testid="push-on" className="text-lg">
        알림을 받을 수 있어요
      </p>
    );
  }

  if (state === "denied" || state === "unsupported") {
    return (
      <p
        role="alert"
        data-testid="push-off"
        className={`${ELDER_NOTE} font-bold`}
      >
        {state === "denied" ? "알림이 꺼져 있어요." : "이 화면에서는 알림을 켤 수 없어요."}{" "}
        {HELPER}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={turnOn}
        disabled={state === "working"}
        className={ELDER_MAIN}
      >
        {state === "working" ? "알림을 켜는 중…" : "알림 받기"}
      </button>
      {state === "error" ? (
        <p role="alert" className="text-2xl font-medium">
          알림을 켜지 못했어요. 잠시 뒤에 다시 눌러 주세요.
        </p>
      ) : (
        <p className="text-lg">
          누르신 다음 &lsquo;허용&rsquo;을 눌러 주세요. 돈이 잘 나갔는지 여쭐 때 알림이 와요.
        </p>
      )}
    </div>
  );
}
