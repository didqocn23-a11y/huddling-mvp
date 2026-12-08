// 날짜는 모두 한국 시간으로 다룬다 (decisions D7).

// 한국 시간 기준 오늘 (YYYY-MM-DD)
export function todayKst() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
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

const pad = (n: number) => String(n).padStart(2, "0");

function lastDayOf(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// 항목의 다음 나가는 날 (오늘 포함). 그달에 없는 날은 그달 마지막 날로 본다.
// 주말·공휴일 옮기기는 S7에서 더한다.
export function nextDueDate(
  item: { repeat: string; due_day: number; due_month: number | null },
  today: string = todayKst(),
) {
  const [ty, tm] = today.split("-").map(Number);
  const candidates: string[] = [];
  for (let i = 0; i < 13; i++) {
    const y = ty + Math.floor((tm - 1 + i) / 12);
    const m = ((tm - 1 + i) % 12) + 1;
    if (item.repeat === "yearly" && item.due_month !== m) continue;
    const d = Math.min(item.due_day, lastDayOf(y, m));
    candidates.push(`${y}-${pad(m)}-${pad(d)}`);
  }
  return candidates.find((date) => date >= today) ?? candidates[0];
}
