"use client";

import { useEffect, useState } from "react";
import {
  SENDER_PUSH_DENIED,
  SENDER_PUSH_FAILED,
  SENDER_PUSH_HINT,
  SENDER_PUSH_ON,
  SENDER_PUSH_ON_BUTTON,
  SENDER_PUSH_TITLE,
  SENDER_PUSH_UNSUPPORTED,
} from "@/lib/messages";
import { pushAvailable, subscribePush } from "@/lib/push-client";
import { Button } from "@/components/ui";
import { saveSenderPush } from "./sender-push-actions";

// 발신인 '오늘' 화면: '도와주세요'를 이 휴대폰 알림으로 받기 (B 묶음).
// 알림 프로그램은 public/sender-sw.js. 알림을 누르면 '오늘' 화면이 열린다.
// 켜져 있으면 한 줄로 접는다.

type State = "checking" | "ask" | "working" | "on" | "denied" | "unsupported" | "error";

const WORKER = "/sender-sw.js";
const SCOPE = "/today";

async function subscribeAndSave(): Promise<State> {
  const sub = await subscribePush(WORKER, SCOPE);
  if (!sub) return "error";
  const result = await saveSenderPush(sub.toJSON());
  if (result === "login") {
    window.location.reload();
    return "checking";
  }
  return result === "ok" ? "on" : "error";
}

export function SenderPushSetup() {
  const [state, setState] = useState<State>("checking");

  // 이미 허용했으면 조용히 다시 저장해 둔다 (주소가 바뀌었을 수 있다)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: State;
      if (!pushAvailable()) next = "unsupported";
      else if (Notification.permission === "denied") next = "denied";
      else if (Notification.permission === "granted") {
        next = await subscribeAndSave().catch((): State => "error");
      } else next = "ask";
      if (!cancelled) setState(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function turnOn() {
    setState("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") setState(await subscribeAndSave());
      else if (permission === "denied") setState("denied");
      else setState("ask");
    } catch {
      setState("error");
    }
  }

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
