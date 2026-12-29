"use client";

import { useSyncExternalStore } from "react";

// 손가락으로 누르는 화면(휴대폰)인가 [가정: 실제 기기로 확인 필요]. 서버에서는 알 수 없어 null.
const TOUCH_QUERY = "(pointer: coarse)";
function subscribe(onChange: () => void) {
  const media = window.matchMedia(TOUCH_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
export const useTouch = () =>
  useSyncExternalStore(
    subscribe,
    (): boolean | null => window.matchMedia(TOUCH_QUERY).matches,
    () => null,
  );
