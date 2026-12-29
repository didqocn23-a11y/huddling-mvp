// 이번 달 요약 (D34). '돈 나가는 날' 목록과 우편함 아래 한 줄에 쓴다 (문장은 이름 없이, D38).
// 어르신의 물음 "이번 달 낼 돈 다 나갔나? 밀린 건 없나?"에 답한다 (12/15 사용자).
// 날짜 계산은 lib/schedule.ts, 문장은 lib/messages.ts (D26).
// 앱은 통장을 보지 않는다: '나갔어요'는 어르신(또는 발신인)이 알려 주신 것이다.

import type { MonthStatus } from "./messages";
import { addDays, d0Of, dueDateInMonth, monthAt, monthStartAt, nextDueDate } from "./schedule";

export type MonthItem = {
  id: string;
  name: string;
  kind: string;
  repeat: string;
  due_day: number;
  due_month: number | null;
};

export type MonthOccurrence = {
  item_id: string;
  name: string;
  due_date: string;
  d0: string;
  state: string;
  reply_kind: string | null;
  reply_source: string | null;
};

export type MonthData = {
  items: MonthItem[];
  holidays: string[];
  occurrences: MonthOccurrence[];
};

export type MonthRow = {
  d0: string;
  name: string;
  status: MonthStatus;
  bySender: boolean; // 발신인이 확인해 기록함
  overdue: boolean; // 지난달 것
};

export type MonthSummary = {
  monthDate: string; // 이번 달 1일
  today: string; // 목록 상태 글('오늘 나가요')에 쓴다
  rows: MonthRow[];
  next: { d0: string } | null; // 다음에 돈이 나가는 가장 가까운 날
};

function statusOf(o: MonthOccurrence | undefined, d0: string, today: string): MonthStatus {
  if (!o) return d0 >= today ? "upcoming" : "checking";
  if (o.state === "paid") return "paid";
  if (o.state === "resolved") return "resolved";
  if (o.state === "unpaid") return o.reply_kind === "unpaid" ? "unpaid" : "unknown";
  // pending·no_answer: 물어봤는데 답이 없음 (답할 수 있는 물음은 위에 따로 나오므로 여기는 기한이 지난 것)
  return "unknown";
}

export function buildMonthSummary(data: MonthData, today: string): MonthSummary | null {
  if (data.items.length === 0) return null;
  const [y, m] = monthAt(today);
  const monthDate = monthStartAt(today);
  const holidays = new Set(data.holidays);

  // 지난달까지 끝나지 않은 것 (해결될 때까지 남는다)
  const overdue: MonthRow[] = data.occurrences
    .filter((o) => o.due_date < monthDate)
    .map((o) => ({
      d0: o.d0,
      name: o.name,
      status: statusOf(o, o.d0, today),
      bySender: false,
      overdue: true,
    }));

  // 이번 달에 나가는 것
  const thisMonth: MonthRow[] = data.items
    .map((item) => {
      const due = dueDateInMonth(item, y, m);
      if (!due) return null;
      const d0 = d0Of(due, holidays);
      const o = data.occurrences.find((x) => x.item_id === item.id && x.due_date === due);
      // 여쭙는 날(나간 다음 날)이 지났는데 회차가 없으면 앱이 아는 게 없다 (늦게 등록함, 쉬던 달 등) → 빼고 센다
      if (!o && d0 < addDays(today, -1)) return null;
      return {
        d0,
        name: item.name,
        status: statusOf(o, d0, today),
        bySender: o?.reply_source === "sender",
        overdue: false,
      };
    })
    .filter((r): r is MonthRow => r !== null)
    .sort((a, b) => a.d0.localeCompare(b.d0));

  // 이번 달 회차인데 위 목록에 안 잡힌 것(달 중간에 나가는 날을 바꿈 등)도 보인다.
  // 실제로 여쭌 회차라서 빼면 '밀린 것'이나 '나간 것'이 사라진다 (12/15 검수).
  const matched = new Set(
    data.items.map((item) => `${item.id}:${dueDateInMonth(item, y, m) ?? ""}`),
  );
  for (const o of data.occurrences) {
    if (o.due_date < monthDate || matched.has(`${o.item_id}:${o.due_date}`)) continue;
    const status = statusOf(o, o.d0, today);
    thisMonth.push({
      d0: o.d0,
      name: o.name,
      status,
      bySender: o.reply_source === "sender",
      overdue: false,
    });
  }
  thisMonth.sort((a, b) => a.d0.localeCompare(b.d0));

  const rows = [...overdue, ...thisMonth];
  return { monthDate, today, rows, next: nextToGo(thisMonth, data.items, today, holidays) };
}

function nextToGo(
  thisMonth: MonthRow[],
  items: MonthItem[],
  today: string,
  holidays: Set<string>,
) {
  const ahead = thisMonth.find((r) => r.d0 >= today && r.status === "upcoming");
  if (ahead) return { d0: ahead.d0 };
  // 이번 달에 남은 것이 없으면 다음 달부터 가장 먼저 나가는 날
  const nextMonth = monthStartAt(today, 1);
  const [d0] = items.map((item) => d0Of(nextDueDate(item, nextMonth), holidays)).sort();
  return d0 ? { d0 } : null;
}
