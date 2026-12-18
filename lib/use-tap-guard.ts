"use client";

import { useEffect, useRef } from "react";

// 화면이 뜬 직후·단계가 바뀐 직후 잠깐은 누름을 받지 않는다 (12/16 잘못 눌림 일, UX 검토) [가정: 0.5초].
// 알림을 열 때나 앞 화면에서 누르던 손가락이 새 버튼에 닿는 것을 막는다. key가 바뀔 때마다 다시 잰다.
const TAP_GUARD_MS = 500;

export function useTapGuard(key: unknown) {
  const ready = useRef(false);
  useEffect(() => {
    ready.current = false;
    const t = setTimeout(() => {
      ready.current = true;
    }, TAP_GUARD_MS);
    return () => clearTimeout(t);
  }, [key]);
  return () => !ready.current; // true면 아직 너무 이르다
}
