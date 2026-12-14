// 어르신 화면의 큰 버튼 모양을 한 곳에 (B 묶음). 지금은 흑백, 색·꾸밈은 나중 (D33).
// 크기는 모두 같게: 글씨 2xl, 위아래 넉넉히.

const BASE = "rounded-lg px-4 py-5 text-2xl font-bold disabled:opacity-50";

// 가장 흔히 누르실 버튼 (나갔어요, 알림 받기, 그만두지 않기, 119)
export const ELDER_MAIN = `${BASE} border-2 border-black bg-black text-white`;
// 나머지 버튼
export const ELDER_OTHER = `${BASE} border-2 border-black bg-white text-black`;
// 작은 글씨 링크 모양 (건너뛰기, 그만 받기)
export const ELDER_LINK = "self-start px-1 py-3 text-xl underline disabled:opacity-50";
// 안내 상자
export const ELDER_NOTE = "rounded-lg border-2 p-4 text-2xl leading-snug";

// 누른 것을 몸으로도 알 수 있게 짧게 진동 (안드로이드. 아이폰은 조용히 넘어간다)
export function tapFeedback() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(40);
}
