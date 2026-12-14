// 브라우저 쪽 알림 켜기 도구. 어르신 화면(/a)과 발신인 '오늘' 화면이 같이 쓴다. 비밀 값 없음.

// 알림 회사에 넘길 공개 열쇠를 브라우저가 원하는 모양으로 바꾼다
export function keyToBytes(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

export function pushAvailable() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

// 알림 프로그램을 등록하고, 일할 준비가 될 때까지 기다린다
export async function registerWorker(workerUrl: string, scope: string) {
  const registration = await navigator.serviceWorker.register(workerUrl, {
    scope,
    updateViaCache: "none",
  });
  const worker = registration.installing ?? registration.waiting;
  if (!registration.active && worker) {
    await new Promise<void>((resolve) => {
      worker.addEventListener("statechange", () => {
        if (worker.state === "activated" || worker.state === "redundant") resolve();
      });
    });
  }
  return registration;
}

// 이 휴대폰의 알림 주소(구독)를 만들거나 꺼낸다. 공개 열쇠가 없으면 null.
export async function subscribePush(workerUrl: string, scope: string) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey) return null;
  const registration = await registerWorker(workerUrl, scope);
  const options = { userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) };
  try {
    return await registration.pushManager.subscribe(options);
  } catch {
    // 예전 열쇠로 만든 구독이 남아 있으면 지우고 다시 만든다
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    return registration.pushManager.subscribe(options);
  }
}
