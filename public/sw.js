// 어르신 휴대폰에서 알림을 띄우는 작은 프로그램(서비스 워커). S10 · decisions D20·D23
// 알림 글에서 주소를 받지 않는다. 누르면 언제나 어르신 화면(/a)만 연다 (지킬 것 2: 알림에 링크 없음).

const ELDER_PATH = "/a";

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
      tag: "tongjang-anbu",
      renotify: true,
      lang: "ko",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const target = new URL(ELDER_PATH, self.location.origin).href;
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        const url = new URL(client.url);
        if (url.pathname === ELDER_PATH && "focus" in client) {
          await client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
