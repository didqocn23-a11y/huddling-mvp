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
// 켜져 있으면 한 줄로 접어 화면 맨 아래로 (order-5). 켜야 하면 지금 할 일 바로 아래 (order-3).
// 이 휴대폰이 알림을 못 받으면(아이폰에서 홈 화면에 안 넣음 등) 작은 한 줄로 아래에 (12/15 UX 검토).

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
      <p role="status" data-testid="sender-push-on" className="order-5 text-sm">
        {SENDER_PUSH_TITLE}: {SENDER_PUSH_ON}
      </p>
    );
  }

  if (state === "unsupported") {
    return (
      <p data-testid="sender-push-setup" className="order-5 text-sm">
        {SENDER_PUSH_TITLE}: {SENDER_PUSH_UNSUPPORTED}
      </p>
    );
  }

  return (
    <section
      data-testid="sender-push-setup"
      className="order-3 flex flex-col gap-2 rounded border border-gray-300 p-3"
    >
      <h2 className="font-bold">{SENDER_PUSH_TITLE}</h2>
      <p className="text-sm">{SENDER_PUSH_HINT}</p>
      {state === "denied" ? (
        <p role="alert" className="text-sm">
          {SENDER_PUSH_DENIED}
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
