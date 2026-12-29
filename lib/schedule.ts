// 날짜 계산 (decisions D7). 모든 날짜는 한국 날짜 문자열 "YYYY-MM-DD"로 다룬다.
// - 나가는 날이 주말·공휴일이면 다음 영업일이 D0. 옮기는 것은 D0 하나뿐.
// - D+1, D+3 … 은 D0부터 달력 날짜로 센다.
// - 그달에 없는 날(31일 등)은 그달 마지막 날로 본다.

import { formatKoreanMonthDay, todayKst } from "./dates";

// 시점표 숫자는 여기 한 곳에 모은다 (PRD 3장, 14 조사). 숫자가 바뀌면 여기만 고친다.
export const TIMELINE = {
  taxNotice: -3,
  askFirst: 1,
  askAgain: 3,
  guardianFirst: 7,
  guardianSecond: 14,
  urgent: 25,
  last: 45,
} as const;

// 어르신 화면에 물음이 남는 날수. DB 함수 elder_today·elder_answer의 14와 같게 둔다 (S12).
export const ELDER_ANSWER_DAYS = 14;

// 어르신이 아예 멈추신 뒤 발신인 '지금 할 일'에 그 소식이 남는 날수 [가정]
export const STOP_NOTICE_DAYS = 7;

// 그날 기준 어르신 상태 (S14, decisions D12).
// '이번 달만 쉼'은 쉰 달(paused_month = 그달 1일)이 지나면 저절로 '진행 중'으로 본다.
export function statusOn(elder: { status: string; paused_month?: string | null }, date: string) {
  if (elder.status !== "paused_month") return elder.status;
  const monthStart = `${date.slice(0, 7)}-01`;
  return !elder.paused_month || elder.paused_month < monthStart ? "active" : "paused_month";
}

type Item = { repeat: string; due_day: number; due_month: number | null };

const pad = (n: number) => String(n).padStart(2, "0");

function toUtc(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtc(date: Date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function addDays(date: string, days: number) {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

// from에서 to까지 달력 날수 (D0부터 센 날수, decisions D7)
export function daysBetween(from: string, to: string) {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);
}

// 0=일 … 6=토
export function weekday(date: string) {
  return toUtc(date).getUTCDay();
}

export function isBusinessDay(date: string, holidays: Set<string>) {
  const w = weekday(date);
  return w !== 0 && w !== 6 && !holidays.has(date);
}

export function nextBusinessDay(date: string, holidays: Set<string>) {
  let d = date;
  while (!isBusinessDay(d, holidays)) d = addDays(d, 1);
  return d;
}

function lastDayOf(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// 그 날짜가 든 달에서 offset 달 뒤(앞이면 음수)의 [연, 월] (12/15 중복 정리: 달 계산은 여기 한 곳)
export function monthAt(date: string, offset = 0): [number, number] {
  const [y, m] = date.split("-").map(Number);
  const total = y * 12 + (m - 1) + offset;
  return [Math.floor(total / 12), (total % 12) + 1];
}

// 그 달의 1일 ("2026-12-20", 1 → "2027-01-01")
export function monthStartAt(date: string, offset = 0) {
  const [y, m] = monthAt(date, offset);
  return `${y}-${pad(m)}-01`;
}

// 그 해·그 달에 이 항목이 나가는 원래 날. 그 달에 안 나가면 null.
// 그달에 없는 날(31일 등)은 그달 마지막 날로 본다.
export function dueDateInMonth(item: Item, year: number, month: number) {
  if (item.repeat === "yearly" && item.due_month !== month) return null;
  const day = Math.min(item.due_day, lastDayOf(year, month));
  return `${year}-${pad(month)}-${pad(day)}`;
}

// 항목의 다음 나가는 날 (오늘 포함, 주말·공휴일로 옮기기 전 원래 날)
export function nextDueDate(item: Item, today: string = todayKst()) {
  const candidates: string[] = [];
  for (let i = 0; i < 13; i++) {
    const dueDate = dueDateInMonth(item, ...monthAt(today, i));
    if (dueDate) candidates.push(dueDate);
  }
  return candidates.find((date) => date >= today) ?? candidates[0];
}

// 원래 나가는 날 → D0 (주말·공휴일이면 다음 영업일)
export function d0Of(dueDate: string, holidays: Set<string>) {
  return nextBusinessDay(dueDate, holidays);
}

// 고른 날이 D0 + offset 인 회차를 찾는다.
// D0가 다음 달로 넘어가거나 offset이 크면 몇 달 전 나가는 날일 수 있어 넉넉히 거슬러 본다.
export function occurrenceForDay<T extends Item>(
  item: T,
  date: string,
  offset: number,
  holidays: Set<string>,
): { dueDate: string; d0: string } | null {
  const monthsBack = Math.ceil(Math.max(offset, 0) / 28) + 1;
  for (let i = monthsBack; i >= -1; i--) {
    const dueDate = dueDateInMonth(item, ...monthAt(date, -i));
    if (!dueDate) continue;
    const d0 = d0Of(dueDate, holidays);
    if (addDays(d0, offset) === date) return { dueDate, d0 };
  }
  return null;
}

// "2027-01-16" → "2027년 1월 16일 (토)"
export function formatDateWithWeekday(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일 (${"일월화수목금토"[weekday(date)]})`;
}

// "2026-12-15" → "12월 15일 화요일" (어르신 화면의 돈 나가는 날)
export function formatKoreanMonthDayWeekday(date: string) {
  return `${formatKoreanMonthDay(date)} ${"일월화수목금토"[weekday(date)]}요일`;
}

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(date: string) {
  return DATE_PATTERN.test(date) && fromUtc(toUtc(date)) === date;
}

// 그달 마지막 날 (S20)
export function lastDayOfMonth(date: string) {
  const d = toUtc(date);
  return fromUtc(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}
export function isLastDayOfMonth(date: string) {
  return lastDayOfMonth(date) === date;
}
// 마지막 날 물음에 답하실 수 있는 날: 마지막 날부터 3일 뒤까지 (DB elder_month_check와 같게)
export function inMonthAskDays(today: string) {
  return isLastDayOfMonth(today) || Number(today.slice(8, 10)) <= 3;
}

// '안 나갔어요' 뒤에 다시 여쭐 날 (S19, 12/23 UX 검토): 3일째 → 14일째 → 그달 마지막 날 물음 중
// 내일 이후로 가장 가까운 날. 마지막 날이 오늘이면 다음 달 마지막 날.
export function nextAskAfterUnpaid(d0: string, today: string) {
  const monthEnd = lastDayOfMonth(today) > today ? lastDayOfMonth(today) : lastDayOfMonth(addDays(today, 1));
  return [addDays(d0, TIMELINE.askAgain), addDays(d0, TIMELINE.guardianSecond), monthEnd]
    .filter((d) => d > today)
    .sort()[0];
}
