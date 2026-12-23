"use client";

import { useEffect, useState } from "react";
import { pushAvailable, registerWorker, subscribePush } from "./push-client";

// '알림 켜기' 흐름 한 벌 (B 묶음 중복 정리). 어르신 화면(/a)과 발신인 '오늘' 화면이 같이 쓴다.
// - 화면을 열 때: 이미 허용했으면 조용히 다시 저장한다 (알림 주소가 바뀌었을 수 있다)
// - turnOn: 허용 창을 띄우고, 허용하면 저장한다
// save가 'reload'를 돌려주면(연결이 끊김·로그인 풀림) 화면을 새로 연다.

export type PushState =
  | "checking"
  | "ask"
  | "working"
  | "on"
  | "denied"
  | "unsupported"
  | "error";
export type SaveResult = "ok" | "reload" | "error";

type SubscriptionJson = ReturnType<PushSubscription["toJSON"]>;

export function usePushSetup(
  worker: string,
  scope: string,
  save: (sub: SubscriptionJson) => Promise<SaveResult>,
) {
  const [state, setState] = useState<PushState>("checking");

  // quiet: 화면을 열 때 조용히 다시 저장하는 경우. 같은 주소를 하루 안에 저장했으면 건너뛴다.
  // 서버 함수는 한 줄로 차례로 처리돼서, 저장이 어르신 답을 붙잡아 두지 않게 (12/23 데이터 길 점검)
  async function subscribeAndSave(quiet = false): Promise<PushState> {
    const sub = await subscribePush(worker, scope);
    if (!sub) return "error";
    const key = `push-saved:${scope}`;
    // 어르신 화면만. 발신인은 같은 컴퓨터에서 다른 분이 로그인할 수 있어서 늘 저장한다
    if (quiet && scope === "/a" && recentlySaved(key, sub.endpoint))
      return "on";
    const result = await save(sub.toJSON());
    if (result === "reload") {
      window.location.reload();
      return "checking";
    }
    if (result === "ok") rememberSaved(key, sub.endpoint);
    return result === "ok" ? "on" : "error";
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: PushState;
      if (!pushAvailable()) next = "unsupported";
      else if (Notification.permission === "denied") next = "denied";
      else if (Notification.permission === "granted") {
        next = await subscribeAndSave(true).catch((): PushState => "error");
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

const DAY_MS = 24 * 60 * 60 * 1000;

function recentlySaved(key: string, endpoint: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as {
      e: string;
      t: number;
    } | null;
    return (
      saved !== null && saved.e === endpoint && Date.now() - saved.t < DAY_MS
    );
  } catch {
    return false;
  }
}

function rememberSaved(key: string, endpoint: string) {
  try {
    localStorage.setItem(key, JSON.stringify({ e: endpoint, t: Date.now() }));
  } catch {
    // 저장 못 해도 다음에 다시 저장할 뿐
  }
}

export function forgetSavedPush(scope: string) {
  try {
    localStorage.removeItem(`push-saved:${scope}`);
  } catch {
    // 없으면 그만
  }
}
