"use client";

import { useState } from "react";
import { Button, LINK_BUTTON_CLASS, LINK_MAIN_CLASS } from "@/components/ui";
import { formatPhone } from "@/lib/elders";
import { CALL_BUTTON, CALL_SHOW_NUMBER, callNumber } from "@/lib/messages";
import { useTouch } from "@/lib/use-touch";

// 어르신께 전화하라고 안내하는 칸의 버튼 (12/29 UX 검토). 누른 것은 기록하지 않는다.
// - 휴대폰: 전화 앱이 번호가 채워진 채 열린다
// - 컴퓨터: [번호 보기]를 누르면 번호가 보인다. 도와주세요 칸(urgent)은 바로 보인다
export function CallButton({
  phone,
  label = CALL_BUTTON,
  urgent,
}: {
  phone: string;
  label?: string;
  urgent?: boolean;
}) {
  const touch = useTouch();
  const [shown, setShown] = useState(false);

  if (touch !== false) {
    return (
      <a
        href={`tel:${phone}`}
        data-testid="call-button"
        className={`${urgent ? LINK_MAIN_CLASS : LINK_BUTTON_CLASS} self-start`}
      >
        {label}
      </a>
    );
  }
  if (urgent || shown) {
    return (
      <p data-testid="call-number" className="flex min-h-11 items-center font-bold">
        {callNumber(formatPhone(phone))}
      </p>
    );
  }
  return (
    <Button variant="secondary" type="button" className="self-start" onClick={() => setShown(true)}>
      {CALL_SHOW_NUMBER}
    </Button>
  );
}
