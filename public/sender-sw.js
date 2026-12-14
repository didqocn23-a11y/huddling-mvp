// 발신인 휴대폰에서 '도와주세요' 알림을 띄우는 작은 프로그램(서비스 워커). B 묶음
// 알림 글에서 주소를 받지 않는다. 누르면 언제나 발신인 '오늘' 화면(/today)만 연다.

const SENDER_PATH = "/today";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === "string" ? data.title : "통장안부";
  const body = typeof data.body === "string" ? data.body : "";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/elder-icon-192.png",
      badge: "/elder-badge-96.png",
      tag: "tongjang-anbu-help",
      renotify: true,
      requireInteraction: true,
      lang: "ko",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const target = new URL(SENDER_PATH, self.location.origin).href;
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        const url = new URL(client.url);
        if (url.pathname.startsWith(SENDER_PATH) && "focus" in client) {
          await client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
