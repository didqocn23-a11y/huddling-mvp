"use client";

import { useEffect, useState } from "react";
import { pushAvailable, registerWorker, subscribePush } from "./push-client";

// '알림 켜기' 흐름 한 벌 (B 묶음 중복 정리). 어르신 화면(/a)과 발신인 '오늘' 화면이 같이 쓴다.
// - 화면을 열 때: 이미 허용했으면 조용히 다시 저장한다 (알림 주소가 바뀌었을 수 있다)
// - turnOn: 허용 창을 띄우고, 허용하면 저장한다
// save가 'reload'를 돌려주면(연결이 끊김·로그인 풀림) 화면을 새로 연다.

export type PushState = "checking" | "ask" | "working" | "on" | "denied" | "unsupported" | "error";
export type SaveResult = "ok" | "reload" | "error";

type SubscriptionJson = ReturnType<PushSubscription["toJSON"]>;

export function usePushSetup(
  worker: string,
  scope: string,
  save: (sub: SubscriptionJson) => Promise<SaveResult>,
) {
  const [state, setState] = useState<PushState>("checking");

  async function subscribeAndSave(): Promise<PushState> {
    const sub = await subscribePush(worker, scope);
    if (!sub) return "error";
    const result = await save(sub.toJSON());
    if (result === "reload") {
      window.location.reload();
      return "checking";
    }
    return result === "ok" ? "on" : "error";
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: PushState;
      if (!pushAvailable()) next = "unsupported";
      else if (Notification.permission === "denied") next = "denied";
      else if (Notification.permission === "granted") {
        next = await subscribeAndSave().catch((): PushState => "error");
      } else {
        await registerWorker(worker, scope).catch(() => {});
        next = "ask";
      }
      if (!cancelled) setState(next);
    })();
    return () => {
      cancelled = true;
    };
    // 화면을 처음 열 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function turnOn() {
    setState("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") setState(await subscribeAndSave());
      else if (permission === "denied") setState("denied");
      else setState("ask"); // 창을 그냥 닫은 경우
    } catch {
      setState("error");
    }
  }

  return { state, turnOn };
}
