// 어르신 화면의 버튼과 안내 모양을 한 곳에. 값은 app/a/elder.css, 까닭은 docs/design.md 9장.
// 테두리 상자는 누르는 것에만 쓴다. 읽기만 하는 글은 상자에 넣지 않는다 (12/28 UX 검토).

// 가장 흔히 누르실 버튼 하나 (편지 열기, 알림 받기, 119)
export const ELDER_MAIN = "el-b el-main";
// 나머지 버튼. 누르신 버튼은 data-on을 붙이면 먹색으로 눌린 채 남는다
export const ELDER_OTHER = "el-b";
// 늘 있지만 덜 눈에 띄게 둘 버튼 (도와주세요, G14). 숨기지는 않는다 (가이드라인 4-1 안전).
export const ELDER_QUIET = "el-b el-small";
// 밑줄 글 (그만 받기)
export const ELDER_LINK = "el-link";
// 안내 글
export const ELDER_NOTE = "el-says";
// 버튼과 글을 함께 담는 묶음
export const ELDER_CARD = "el-panel";

// 누른 것을 몸으로도 알 수 있게 짧게 진동 (안드로이드. 아이폰은 조용히 넘어간다)
export function tapFeedback() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(40);
}

export function Check() {
  return (
    <svg className="el-ck" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M3 10.8l4.6 4.6L17 5.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Chevron() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M13.5 2.5L6 10l7.5 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
