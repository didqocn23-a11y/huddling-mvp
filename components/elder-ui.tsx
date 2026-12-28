// 어르신 화면의 큰 버튼 모양을 한 곳에 (B 묶음). 색·모서리 값은 docs/design.md (12/27 브랜드).
// 크기는 모두 같게: 글씨 2xl, 위아래 넉넉히. 색이 안 보여도 테두리와 굵기로 알아보시게 테두리는 늘 둔다.

const BASE =
  "rounded-2xl border-2 px-4 py-5 text-2xl font-bold transition duration-100 ease-out active:scale-[0.98] disabled:opacity-50";

// 가장 흔히 누르실 버튼 하나 (나갔어요, 알림 받기, 그만두지 않기, 119). 감색은 여기에만.
export const ELDER_MAIN = `${BASE} border-primary bg-primary text-white active:bg-primary-strong`;
// 누르신 버튼 (✓와 함께). 감색 버튼과 겹쳐도 무엇을 눌렀는지 가려지게 먹색 (12/27 UX 검토)
export const ELDER_CHOSEN = `${BASE} border-ink bg-ink text-white`;
// 나머지 버튼
export const ELDER_OTHER = `${BASE} border-ink bg-white text-ink`;
// 작은 글씨 링크 모양 (건너뛰기, 그만 받기)
export const ELDER_LINK = "self-start px-1 py-3 text-xl underline underline-offset-4 disabled:opacity-50";
// 안내 상자
export const ELDER_NOTE = "rounded-2xl border-2 border-ink p-4 text-2xl leading-snug";
// 답하신 뒤 "알려 드렸어요" 상자: 옅은 감 바탕 + 먹 테두리
export const ELDER_DONE = `${ELDER_NOTE} bg-primary-soft`;
// 물음 하나를 담는 상자
export const ELDER_CARD = "flex flex-col gap-3 rounded-2xl border-2 border-ink p-4";
// 늘 있지만 덜 눈에 띄게 둘 버튼 (도와주세요, G14). 숨기지는 않는다 (가이드라인 4-1 안전).
export const ELDER_QUIET =
  "rounded-2xl border-2 border-ink bg-white px-4 py-3 text-xl font-bold text-ink transition duration-100 ease-out active:scale-[0.98] disabled:opacity-50";
// 답 버튼 사이 간격 (G3: 노인은 터치 실수가 많다)
export const ELDER_GAP = "gap-6";

// 누른 것을 몸으로도 알 수 있게 짧게 진동 (안드로이드. 아이폰은 조용히 넘어간다)
export function tapFeedback() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(40);
}
