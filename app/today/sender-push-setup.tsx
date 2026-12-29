"use client";

import { useState } from "react";
import {
  SENDER_PUSH_DENIED,
  SENDER_PUSH_FAILED,
  SENDER_PUSH_HINT,
  SENDER_PUSH_MISSING,
  SENDER_PUSH_MISSING_DO,
  SENDER_PUSH_ON,
  SENDER_PUSH_ON_BUTTON,
  SENDER_PUSH_ON_BUTTON_PC,
  SENDER_PUSH_ON_PC,
  SENDER_PUSH_TITLE,
  SENDER_PUSH_UNSUPPORTED,
  SENDER_TEST_BUTTON,
  SENDER_TEST_SENDING,
  SENDER_TEST_SENT,
} from "@/lib/messages";
import { usePushSetup, type SaveResult } from "@/lib/use-push-setup";
import { useAction } from "@/lib/use-action";
import { useTouch } from "@/lib/use-touch";
import { Button, ErrorText } from "@/components/ui";
import { saveSenderPush, sendSenderTestPush } from "./sender-push-actions";

// 발신인 '오늘' 화면: '도와주세요'를 이 휴대폰 알림으로 받기 (B 묶음).
// 알림 프로그램은 public/sender-sw.js. 알림을 누르면 '오늘' 화면이 열린다.
// 켜져 있으면 한 줄로 접어 화면 맨 아래로 (order-5). 켜야 하면 지금 할 일 바로 아래 (order-3).
// 이 휴대폰이 알림을 못 받으면(아이폰에서 홈 화면에 안 넣음 등) 작은 한 줄로 아래에 (12/15 UX 검토).

async function save(sub: Parameters<typeof saveSenderPush>[0]): Promise<SaveResult> {
  const result = await saveSenderPush(sub);
  if (result === "login") return "reload";
  return result === "ok" ? "ok" : "error";
}

// missing: 알림을 받을 곳이 하나도 없을 때. '지금 할 일' 안에 굵은 줄로 보인다 (12/29 UX 검토).
// 휴대폰이면 그 자리에서 바로 켜고, 컴퓨터면 휴대폰으로 열라고 안내한다.
export function SenderPushSetup({ missing = false }: { missing?: boolean }) {
  const { state, turnOn } = usePushSetup("/sender-sw.js", "/today", save);
  const pc = useTouch() === false;

  if (state === "checking" && !missing) return null;

  if (state === "on") {
    return (
      <div data-testid="sender-push-on" className={`${missing ? "" : "order-5"} flex flex-col items-start gap-2 text-sm`}>
        <p role="status">
          {SENDER_PUSH_TITLE}: {pc ? SENDER_PUSH_ON_PC : SENDER_PUSH_ON}
        </p>
        <TestPush />
      </div>
    );
  }

  if (state === "unsupported" && !missing) {
    return (
      <p data-testid="sender-push-setup" className="order-5 text-sm">
        {SENDER_PUSH_TITLE}: {SENDER_PUSH_UNSUPPORTED}
      </p>
    );
  }

  return (
    <section
      data-testid="sender-push-setup"
      className={`flex flex-col gap-2 rounded p-3 ${missing ? "border-2 border-black" : "order-3 border border-gray-300"}`}
    >
      <h2 className="font-bold">{missing ? SENDER_PUSH_MISSING : SENDER_PUSH_TITLE}</h2>
      {missing && pc && <p className="font-bold">{SENDER_PUSH_MISSING_DO}</p>}
      {!missing && <p className="text-sm">{SENDER_PUSH_HINT}</p>}
      {state === "unsupported" && !pc && <p className="text-sm">{SENDER_PUSH_UNSUPPORTED}</p>}
      {state === "denied" && (
        <p role="alert" className="text-sm">
          {SENDER_PUSH_DENIED}
        </p>
      )}
      {(state === "ask" || state === "working" || state === "error") && (
        <div>
          <Button
            variant={missing && pc ? "secondary" : "primary"}
            type="button"
            onClick={turnOn}
            disabled={state === "working"}
          >
            {pc ? SENDER_PUSH_ON_BUTTON_PC : SENDER_PUSH_ON_BUTTON}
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

// [시험 알림 받기]: 켜 둔 알림이 정말 오는지 이 기기에서 본다
function TestPush() {
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);

  async function press() {
    setSent(false);
    const result = await run(async () => {
      const registration = await navigator.serviceWorker.getRegistration("/today");
      const sub = await registration?.pushManager.getSubscription();
      return sendSenderTestPush(sub?.endpoint ?? "");
    });
    setSent(result.status === "saved");
  }

  return (
    <>
      <Button variant="secondary" type="button" disabled={busy} onClick={press}>
        {busy ? SENDER_TEST_SENDING : SENDER_TEST_BUTTON}
      </Button>
      {sent && <p role="status">{SENDER_TEST_SENT}</p>}
      {error && <ErrorText small>{error}</ErrorText>}
    </>
  );
}
