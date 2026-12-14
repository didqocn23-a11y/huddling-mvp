// 날짜는 모두 한국 시간으로 다룬다 (decisions D7).
// 여기에는 '오늘'과 화면 표시용만 둔다. 날짜 계산은 lib/schedule.ts.

// 한국 시간 기준 오늘 (YYYY-MM-DD)
export function todayKst() {
  return toKstDate(new Date().toISOString());
}

// 저장된 때(timestamptz) → 그때의 한국 날짜 (YYYY-MM-DD)
export function toKstDate(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

// 저장된 때(timestamptz) → "오후 7:00" (한국 시간)
export function formatTimeKst(iso: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

// 지금 한국 시간 "HH:MM"
export function nowTimeKst() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
}

// "2027-01-15" → "1/15"
export function formatMonthDay(isoDate: string) {
  const [, m, d] = isoDate.split("-").map(Number);
  return `${m}/${d}`;
}

// "2027-01-15" → "2027년 1월 15일"
export function formatKoreanDate(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}
