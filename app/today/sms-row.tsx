"use client";

import { useState, useSyncExternalStore } from "react";
import { Button, PRESS_CLASS } from "@/components/ui";
import {
  SMS_COPIED,
  SMS_COPY,
  SMS_COPY_FAILED,
  SMS_MARK_SENT,
  SMS_MARKING,
  SMS_OPEN,
  SMS_UNDO,
  smsSentNote,
} from "@/lib/messages";

export type SmsGuardian = {
  id: string;
  name: string;
  phone: string;
  maskedPhone: string;
  sentTime: string | null; // '보냄'으로 적은 때 (한국 시간 글)
  messageId: string | null; // 그 기록 (되돌릴 때)
  undoable: boolean; // 오늘 적은 것만 되돌린다
};

// 손가락으로 누르는 화면(휴대폰)인가 [가정: 실제 기기로 확인 필요].
// 서버에서는 알 수 없어 null: 알기 전에는 버튼을 감춰 잘못 누르지 않게 한다 (12/23 개발자 검토).
const TOUCH_QUERY = "(pointer: coarse)";
function subscribe(onChange: () => void) {
  const media = window.matchMedia(TOUCH_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const useTouch = () =>
  useSyncExternalStore(
    subscribe,
    (): boolean | null => window.matchMedia(TOUCH_QUERY).matches,
    () => null,
  );

// 지정인 한 분 줄 (지정인 칸·도와주세요 칸이 같이 쓴다, 12/23 사용자·UX 검토)
// - 휴대폰: [문자 보내기] 한 번 = 문자 앱 열기 + '보냄'으로 적기
// - 컴퓨터: [문안 복사](번호와 문안) → 휴대폰으로 보낸 뒤 [보냈다고 적기]
// - 적은 뒤: "✓ 보냈다고 적었어요 (12:03)" + 오늘이면 [적은 것 되돌리기]
export function SmsRow({
  guardian: g,
  smsText,
  busy,
  onMark,
  onUndo,
}: {
  guardian: SmsGuardian;
  smsText: string;
  busy: boolean;
  onMark: () => void;
  onUndo: (messageId: string) => void;
}) {
  const touch = useTouch();
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${g.phone}\n${smsText}`);
      setCopied("done");
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied("failed");
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-2">
      <span>
        {g.name} 님 {g.maskedPhone}
      </span>
      {g.sentTime ? (
        <>
          <span className="text-sm">{smsSentNote(g.sentTime)}</span>
          {g.undoable && g.messageId && (
            <Button
              variant="secondary"
              type="button"
              disabled={busy}
              className="text-sm"
              onClick={() => onUndo(g.messageId as string)}
            >
              {SMS_UNDO}
            </Button>
          )}
        </>
      ) : touch === null ? null : touch ? (
        <a
          href={`sms:${g.phone}?body=${encodeURIComponent(smsText)}`}
          onClick={() => {
            if (!busy) onMark();
          }}
          aria-disabled={busy}
          className={`inline-flex min-h-11 items-center rounded-[10px] bg-ink px-4 py-2 text-white ${PRESS_CLASS} ${busy ? "opacity-50" : ""}`}
        >
          {busy ? SMS_MARKING : SMS_OPEN}
        </a>
      ) : (
        <>
          <Button type="button" onClick={copy}>
            {SMS_COPY}
          </Button>
          <Button variant="secondary" type="button" disabled={busy} onClick={onMark}>
            {busy ? SMS_MARKING : SMS_MARK_SENT}
          </Button>
          {copied === "done" && <span className="text-sm">{SMS_COPIED}</span>}
          {copied === "failed" && <span className="text-sm">{SMS_COPY_FAILED}</span>}
        </>
      )}
    </li>
  );
}
