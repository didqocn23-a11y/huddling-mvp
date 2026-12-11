"use client";

import { useEffect, useState } from "react";
import { savePushSubscription } from "./actions";

// 어르신 화면의 "알림 받기" (S10 · decisions D20·D23). 글씨와 버튼을 크게.
// 알림 프로그램은 public/sw.js. 알림을 누르면 이 화면(/a)이 열린다.

type PushState = "checking" | "ask" | "working" | "on" | "denied" | "unsupported" | "error";

const HELPER = "통장안부를 함께 챙겨 드리는 분께 도움을 청해 주세요.";

// 알림 회사에 넘길 공개 열쇠를 브라우저가 원하는 모양으로 바꾼다
function keyToBytes(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

function pushAvailable() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

async function registerWorker() {
  await navigator.serviceWorker.register("/sw.js", { scope: "/a", updateViaCache: "none" });
  return navigator.serviceWorker.ready;
}

// 이 휴대폰의 알림 주소(구독)를 만들거나 꺼내서 서버에 저장한다
async function subscribeAndSave(): Promise<PushState> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey) return "error";

  const registration = await registerWorker();
  const options = { userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) };
  let sub: PushSubscription;
  try {
    sub = await registration.pushManager.subscribe(options);
  } catch {
    // 예전 열쇠로 만든 구독이 남아 있으면 지우고 다시 만든다
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    sub = await registration.pushManager.subscribe(options);
  }

  const result = await savePushSubscription(sub.toJSON());
  if (result === "ok") return "on";
  if (result === "not_connected") {
    window.location.reload(); // 연결이 끊긴 기기 → 코드 넣는 화면으로
    return "checking";
  }
  return "error";
}

export function PushSetup() {
  const [state, setState] = useState<PushState>("checking");

  // 화면을 열 때: 이미 허용했으면 조용히 다시 저장해 둔다 (주소가 바뀌었을 수 있다)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: PushState;
      if (!pushAvailable()) next = "unsupported";
      else if (Notification.permission === "denied") next = "denied";
      else if (Notification.permission === "granted") {
        next = await subscribeAndSave().catch((): PushState => "error");
      } else {
        await registerWorker().catch(() => {});
        next = "ask";
      }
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
      else setState("ask"); // 창을 그냥 닫으신 경우
    } catch {
      setState("error");
    }
  }

  if (state === "checking") return null;

  if (state === "on") {
    return (
      <p
        role="status"
        data-testid="push-on"
        className="rounded-lg border-2 border-green-700 bg-green-50 p-4 text-2xl font-bold text-green-900"
      >
        알림을 받을 수 있어요
      </p>
    );
  }

  if (state === "denied" || state === "unsupported") {
    return (
      <p
        role="alert"
        data-testid="push-off"
        className="rounded-lg border-2 border-amber-600 bg-amber-50 p-4 text-2xl font-bold leading-snug text-amber-900"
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
        className="rounded-lg bg-green-700 px-4 py-5 text-2xl font-bold text-white disabled:opacity-50"
      >
        {state === "working" ? "알림을 켜는 중…" : "알림 받기"}
      </button>
      {state === "error" ? (
        <p role="alert" className="text-2xl font-medium text-red-700">
          알림을 켜지 못했어요. 잠시 뒤에 다시 눌러 주세요.
        </p>
      ) : (
        <p className="text-lg text-gray-600">
          누르신 다음 &lsquo;허용&rsquo;을 눌러 주세요. 돈이 잘 나갔는지 여쭐 때 알림이 와요.
        </p>
      )}
    </div>
  );
}
