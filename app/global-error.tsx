"use client";

import { useEffect } from "react";
import { SCREEN_FAILED, SCREEN_RELOAD } from "@/lib/messages";

// 맨 바깥 틀(app/layout.tsx)까지 실패했을 때. 우리 디자인 파일도 없을 수 있어 모양을 여기 적는다.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <html lang="ko">
      <body style={{ margin: 0, padding: 24, background: "#fff", color: "#1d2b30", fontFamily: "sans-serif" }}>
        <title>통장안부</title>
        <p role="alert" style={{ fontSize: 24, lineHeight: 1.4 }}>
          {SCREEN_FAILED}
        </p>
        <button
          type="button"
          onClick={() => retry()}
          style={{ minHeight: 64, padding: "12px 24px", fontSize: 24, color: "#fff", background: "#1d2b30", border: 0, borderRadius: 16 }}
        >
          {SCREEN_RELOAD}
        </button>
      </body>
    </html>
  );
}
