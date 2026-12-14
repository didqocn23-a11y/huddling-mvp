"use client";

import {
  SENDER_PUSH_DENIED,
  SENDER_PUSH_FAILED,
  SENDER_PUSH_HINT,
  SENDER_PUSH_ON,
  SENDER_PUSH_ON_BUTTON,
  SENDER_PUSH_TITLE,
  SENDER_PUSH_UNSUPPORTED,
} from "@/lib/messages";
import { usePushSetup, type SaveResult } from "@/lib/use-push-setup";
import { Button } from "@/components/ui";
import { saveSenderPush } from "./sender-push-actions";

// 발신인 '오늘' 화면: '도와주세요'를 이 휴대폰 알림으로 받기 (B 묶음).
// 알림 프로그램은 public/sender-sw.js. 알림을 누르면 '오늘' 화면이 열린다.
// 켜져 있으면 한 줄로 접는다.

async function save(sub: Parameters<typeof saveSenderPush>[0]): Promise<SaveResult> {
  const result = await saveSenderPush(sub);
  if (result === "login") return "reload";
  return result === "ok" ? "ok" : "error";
}

export function SenderPushSetup() {
  const { state, turnOn } = usePushSetup("/sender-sw.js", "/today", save);

  if (state === "checking") return null;

  if (state === "on") {
    return (
      <p role="status" data-testid="sender-push-on" className="text-sm">
        {SENDER_PUSH_TITLE}: {SENDER_PUSH_ON}
      </p>
    );
  }

  return (
    <section
      data-testid="sender-push-setup"
      className="flex flex-col gap-2 rounded border border-gray-300 p-3"
    >
      <h2 className="font-bold">{SENDER_PUSH_TITLE}</h2>
      <p className="text-sm">{SENDER_PUSH_HINT}</p>
      {state === "denied" || state === "unsupported" ? (
        <p role="alert" className="text-sm">
          {state === "denied" ? SENDER_PUSH_DENIED : SENDER_PUSH_UNSUPPORTED}
        </p>
      ) : (
        <div>
          <Button type="button" onClick={turnOn} disabled={state === "working"}>
            {SENDER_PUSH_ON_BUTTON}
          </Button>
        </div>
      )}
      {state === "error" && (
        <p role="alert" className="text-sm">
          {SENDER_PUSH_FAILED}
        </p>
      )}
    </section>
  );
}
