"use client";

import { ELDER_MAIN } from "@/components/elder-ui";
import { RELOAD_BUTTON } from "@/lib/messages";

// 화면을 못 불러왔을 때 다시 여는 버튼. 홈 화면에서 연 앱에는 새로고침 버튼이 없다.
export function ReloadButton() {
  return (
    <button type="button" className={ELDER_MAIN} onClick={() => window.location.reload()}>
      {RELOAD_BUTTON}
    </button>
  );
}
