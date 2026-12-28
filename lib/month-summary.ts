// 이번 달 요약 (D34). 물음이 없는 날 어르신 화면 맨 위에 나온다.
// 어르신의 물음 "이번 달 낼 돈 다 나갔나? 밀린 건 없나?"에 답한다 (12/15 사용자).
// 날짜 계산은 lib/schedule.ts, 문장은 lib/messages.ts (D26).
// 앱은 통장을 보지 않는다: '나갔어요'는 어르신(또는 발신인)이 알려 주신 것이다.

import {
  MONTH_ASK_AFTER,
  monthAllDone,
  monthFirst,
  monthNext,
  monthNone,
  monthProblemHeadline,
  monthProblemHelp,
  monthSoFar,
  monthStart,
  type MonthStatus,
  type Sender,
} from "./messages";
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
  headline: string;
  lines: string[];
  rows: MonthRow[];
  // 다음에 나갈 돈: 가장 가까운 날과 그날 나가는 것 모두
  next: { d0: string; names: string[] } | null;
};

const PROBLEM: MonthStatus[] = ["unpaid", "unknown"];

function statusOf(o: MonthOccurrence | undefined, d0: string, today: string): MonthStatus {
  if (!o) return d0 >= today ? "upcoming" : "checking";
  if (o.state === "paid") return "paid";
  if (o.state === "resolved") return "resolved";
  if (o.state === "unpaid") return o.reply_kind === "unpaid" ? "unpaid" : "unknown";
  // pending·no_answer: 물어봤는데 답이 없음 (답할 수 있는 물음은 위에 따로 나오므로 여기는 기한이 지난 것)
  return "unknown";
}

export function buildMonthSummary(
  data: MonthData,
  today: string,
  sender: Sender,
): MonthSummary | null {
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
  const next = nextToGo(thisMonth, data.items, today, holidays);
  const problems = rows.filter((r) => PROBLEM.includes(r.status));

  if (problems.length > 0) {
    return {
      monthDate,
      today,
      headline: monthProblemHeadline(problems),
      lines: [monthProblemHelp(sender)],
      rows,
      next,
    };
  }

  const done = thisMonth.filter((r) => r.status === "paid" || r.status === "resolved");
  const rest = thisMonth.filter((r) => r.status === "upcoming" || r.status === "checking");

  if (thisMonth.length === 0) {
    const later = nextAfterMonth(data.items, today, holidays);
    return {
      monthDate,
      today,
      headline: monthNone(monthDate),
      lines: later ? [monthNext(later.d0, later.name, false)] : [],
      rows,
      next,
    };
  }

  if (rest.length === 0) {
    const later = nextAfterMonth(data.items, today, holidays);
    return {
      monthDate,
      today,
      headline: monthAllDone(
        monthDate,
        done.map((r) => r.name),
      ),
      lines: [
        ...(done.length > 1 ? [done.map((r) => r.name).join(", ")] : []),
        ...(later ? [monthNext(later.d0, later.name, false)] : []),
      ],
      rows,
      next,
    };
  }

  const first = rest[0];
  if (done.length === 0) {
    return {
      monthDate,
      today,
      headline: monthStart(monthDate, thisMonth.length),
      lines: [monthFirst(first.d0, first.name, first.status === "checking"), MONTH_ASK_AFTER],
      rows,
      next,
    };
  }

  return {
    monthDate,
    today,
    headline: monthSoFar(
      monthDate,
      done.map((r) => r.name),
      thisMonth.length,
    ),
    // '아직 안 나간 돈은 없어요'는 뺐다: 앱이 모르는 걸 단정하고 다음 줄과 부딪힘 (12/15 UX 검토, 3-6·2-1)
    lines: [monthNext(first.d0, first.name, first.status === "checking")],
    rows,
    next,
  };
}

function nextToGo(
  thisMonth: MonthRow[],
  items: MonthItem[],
  today: string,
  holidays: Set<string>,
) {
  const ahead = thisMonth.filter((r) => r.d0 >= today && r.status === "upcoming");
  if (ahead.length > 0) {
    const d0 = ahead[0].d0;
    return { d0, names: ahead.filter((r) => r.d0 === d0).map((r) => r.name) };
  }
  const first = nextAfterMonth(items, today, holidays);
  if (!first) return null;
  const nextMonth = monthStartAt(today, 1);
  return {
    d0: first.d0,
    names: items
      .filter((item) => d0Of(nextDueDate(item, nextMonth), holidays) === first.d0)
      .map((item) => item.name),
  };
}

// 다음 달부터 가장 먼저 나가는 것
function nextAfterMonth(items: MonthItem[], today: string, holidays: Set<string>) {
  const nextMonth = monthStartAt(today, 1);
  return items
    .map((item) => ({
      name: item.name,
      d0: d0Of(nextDueDate(item, nextMonth), holidays),
    }))
    .sort((a, b) => a.d0.localeCompare(b.d0))[0];
}
