// S21 지표 세기 (PRD 5장, decisions D16·D32, 12/22 UX 검토·사용자 "추천으로 해").
// 화면 없이 숫자만 계산한다. 날짜는 한국 날짜 "YYYY-MM-DD".
import { toKstDate } from "./dates";
import { addDays } from "./schedule";

export type MetricsInput = {
  from: string; // 기간 첫날
  to: string; // 기간 끝날
  today: string;
  elders: { id: string; call_name: string; stopped_at: string | null }[];
  // 어르신께 간 묻는 알림 (다음 날 묻기·3일째 다시 여쭘). guardian_id 없는 것만.
  asks: {
    id: string;
    elder_id: string;
    kind: string; // ask_d1 | ask_d3
    status: string;
    send_date: string;
    sent_at: string | null;
    occurrenceIds: string[];
  }[];
  // 지정인 문자 (발신인 휴대폰). 보낸 것만.
  guardianMessages: { kind: string; sent_at: string | null; occurrenceIds: string[] }[];
  replies: {
    occurrence_id: string;
    elder_id: string;
    kind: string;
    reason: string | null;
    source: string; // elder | sender
    recorded_at: string;
    elder_initiated: boolean;
  }[];
  occurrences: { id: string; elder_id: string; d0: string; month_mark: string | null }[];
  monthChecks: {
    elder_id: string;
    ask_date: string;
    status: string;
    answer: string | null;
    answered_at: string | null;
  }[];
  helps: { elder_id: string; requested_at: string }[];
  stops: { elder_id: string; mode: string; created_at: string }[];
};

// 목표 (PRD 5장, 실험 전에 정한 [가정])
export const GOAL = { stayed: 3, answerRate: 0.7, initiated: 2, quitLimit: 2, quitMonths: 2 };
// 지정인 문자 뒤 이어진 기록을 보는 날수 [가정]
export const FOLLOW_DAYS = 3;

const inRange = (date: string, from: string, to: string) => date >= from && date <= to;

export function computeMetrics(input: MetricsInput) {
  const { from, to, today } = input;
  const elderReplies = input.replies.filter((r) => r.source === "elder");

  // 기간 안의 달 목록 ("2027-01" …)
  const months: string[] = [];
  for (let d = `${from.slice(0, 7)}-01`; d <= to; ) {
    months.push(d.slice(0, 7));
    const [y, m] = d.split("-").map(Number);
    d = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  }
  const passedMonths = months.filter((m) => `${m}-01` <= today);

  // 아예 멈추신 때: 기록(12/22부터) 또는 지금 상태
  const quitAt = new Map<string, string>();
  for (const s of input.stops) {
    if (s.mode !== "all") continue;
    const d = toKstDate(s.created_at);
    if (inRange(d, from, to) && !quitAt.has(s.elder_id)) quitAt.set(s.elder_id, d);
  }
  for (const e of input.elders) {
    if (!e.stopped_at) continue;
    const d = toKstDate(e.stopped_at);
    if (inRange(d, from, to) && !quitAt.has(e.id)) quitAt.set(e.id, d);
  }

  // ---- 지표 1: 달마다 직접 답이 한 번 이상, 아예 멈춤 없음 ----
  const answeredMonths = new Map<string, Set<string>>();
  const mark = (elderId: string, date: string) => {
    if (!inRange(date, from, to)) return;
    answeredMonths.set(elderId, (answeredMonths.get(elderId) ?? new Set()).add(date.slice(0, 7)));
  };
  for (const r of elderReplies) mark(r.elder_id, toKstDate(r.recorded_at));
  for (const c of input.monthChecks) if (c.answered_at) mark(c.elder_id, toKstDate(c.answered_at));

  const perElder = input.elders.map((e) => {
    const done = answeredMonths.get(e.id) ?? new Set<string>();
    return {
      id: e.id,
      name: `${e.call_name}님`,
      months: months.map((m) => ({ month: m, answered: done.has(m), passed: `${m}-01` <= today })),
      quit: quitAt.get(e.id) ?? null,
      stayed:
        !quitAt.has(e.id) && passedMonths.length > 0 && passedMonths.every((m) => done.has(m)),
    };
  });
  const stayed = perElder.filter((e) => e.stayed).length;

  // ---- 지표 2: 닿은 물음 중 직접 답하신 것 ----
  // 한 물음의 답 = 그 물음이 나간 뒤, 같은 회차의 다음 물음이 나가기 전까지 기록된 답
  const delivered = input.asks
    .filter((m) => m.status === "sent" && m.sent_at && inRange(m.send_date, from, to))
    .sort((a, b) => (a.sent_at as string).localeCompare(b.sent_at as string));
  const asksByOcc = new Map<string, string[]>();
  for (const m of input.asks) {
    if (m.status !== "sent" || !m.sent_at) continue;
    for (const o of m.occurrenceIds) asksByOcc.set(o, [...(asksByOcc.get(o) ?? []), m.sent_at]);
  }
  const answeredBy = (source: string, m: (typeof delivered)[number]) =>
    m.occurrenceIds.some((o) => {
      const next = (asksByOcc.get(o) ?? []).filter((t) => t > (m.sent_at as string)).sort()[0];
      return input.replies.some(
        (r) =>
          r.occurrence_id === o &&
          r.source === source &&
          r.recorded_at >= (m.sent_at as string) &&
          (!next || r.recorded_at < next),
      );
    });
  let reached = 0;
  let selfAnswered = 0;
  let senderAnswered = 0;
  for (const m of delivered) {
    reached++;
    if (answeredBy("elder", m)) selfAnswered++;
    else if (answeredBy("sender", m)) senderAnswered++;
  }
  for (const c of input.monthChecks) {
    if (c.status !== "sent" || !inRange(c.ask_date, from, to)) continue;
    reached++;
    if (c.answer) selfAnswered++;
  }
  const answerRate = reached > 0 ? selfAnswered / reached : null;

  // ---- 지표 3: 먼저 연락하심 · 도와주세요 ----
  const initiatedIds = new Set<string>();
  for (const r of input.replies) {
    if (r.elder_initiated && inRange(toKstDate(r.recorded_at), from, to))
      initiatedIds.add(r.elder_id);
  }
  for (const h of input.helps) {
    if (inRange(toKstDate(h.requested_at), from, to)) initiatedIds.add(h.elder_id);
  }

  // ---- 그만두기: 첫 두 달 안에 아예 멈추신 분 ----
  const firstMonths = new Set(months.slice(0, GOAL.quitMonths));
  const quitEarly = [...quitAt.values()].filter((d) => firstMonths.has(d.slice(0, 7))).length;

  // ---- 목표 없이 세는 것 ----
  const occIn = input.occurrences.filter((o) => inRange(o.d0, from, to));
  const occIds = new Set(occIn.map((o) => o.id));
  // ★: '아직 안 냈어요'·'모르겠어요'가 한 번이라도 있던 회차 + 마지막 날 고지서로 찾은 회차 (found)
  const starReasons = new Map<string, number>();
  const starOcc = new Set<string>();
  for (const o of occIn) {
    const said = input.replies.filter(
      (r) => r.occurrence_id === o.id && (r.kind === "unpaid" || r.kind === "unknown"),
    );
    if (said.length > 0 || o.month_mark === "found") {
      starOcc.add(o.id);
      // 까닭 묶음: 고른 까닭 / 모르겠어요 / 까닭 없음 / 마지막 날 고지서로 찾음
      const key =
        said.length === 0
          ? "month"
          : (said.find((r) => r.reason)?.reason ??
            (said[0].kind === "unknown" ? "unknown" : "none"));
      starReasons.set(key, (starReasons.get(key) ?? 0) + 1);
    }
  }
  const doubleStar = occIn.filter((o) => o.month_mark === "missed").length;
  // ☆: 3일째 다시 여쭈었는데(어제까지) 그 뒤 직접 답이 없는 회차
  const reasked = new Set<string>();
  for (const m of input.asks) {
    if (m.kind !== "ask_d3" || m.status !== "sent" || !m.sent_at || m.send_date >= today) continue;
    for (const o of m.occurrenceIds) {
      if (!occIds.has(o)) continue;
      const answered = elderReplies.some(
        (r) => r.occurrence_id === o && r.recorded_at >= (m.sent_at as string),
      );
      if (!answered) reasked.add(o);
    }
  }

  const guardianIn = input.guardianMessages.filter(
    (m) => m.sent_at && inRange(toKstDate(m.sent_at), from, to),
  );
  // 지정인 문자 뒤 3일 안에 그 회차에 답이나 대신 기록이 이어진 것 [가정]
  const followed = guardianIn.filter((m) =>
    m.occurrenceIds.some((o) =>
      input.replies.some(
        (r) =>
          r.occurrence_id === o &&
          r.recorded_at >= (m.sent_at as string) &&
          toKstDate(r.recorded_at) <= addDays(toKstDate(m.sent_at as string), FOLLOW_DAYS),
      ),
    ),
  ).length;

  const stopsIn = input.stops.filter((s) => inRange(toKstDate(s.created_at), from, to));

  return {
    months,
    perElder,
    goalsMet: 0,
    stayed,
    answer: { reached, selfAnswered, senderAnswered, rate: answerRate },
    initiated: initiatedIds.size,
    quitEarly,
    star: { count: starOcc.size, reasons: starReasons },
    hollowStar: reasked.size,
    doubleStar,
    guardian: { sent: guardianIn.length, followed },
    stops: {
      month: stopsIn.filter((s) => s.mode === "month").length,
      all: stopsIn.filter((s) => s.mode === "all").length,
    },
  };
}

export type Metrics = ReturnType<typeof computeMetrics>;

// 판정 지표 셋 중 채운 수
export function goalsMet(m: Metrics) {
  return [
    m.stayed >= GOAL.stayed,
    m.answer.rate !== null && m.answer.rate >= GOAL.answerRate,
    m.initiated >= GOAL.initiated,
  ].filter(Boolean).length;
}

// 지표 기간. 실험은 2027년 1~3월, 12월은 시험 (판정에 안 들어감)
export const PERIODS = {
  main: { from: "2027-01-01", to: "2027-03-31" },
  trial: { from: "2026-12-01", to: "2026-12-31" },
} as const;
export type PeriodKey = keyof typeof PERIODS;

// ---------- S22: 지운 분의 숫자 (이름 없이, 12/22 사용자 "추천으로 해") ----------
// 지울 때 기간마다 그분 숫자만 남긴다. 누구였는지 알 수 있는 값은 넣지 않는다.
export type ElderSnapshot = {
  stayed: boolean;
  quit: boolean; // 첫 두 달 안에 아예 멈추심
  reached: number;
  selfAnswered: number;
  senderAnswered: number;
  initiated: boolean;
  star: number;
  starReasons: Record<string, number>;
  hollowStar: number;
  doubleStar: number;
  guardianSent: number;
  guardianFollowed: number;
  stopsMonth: number;
  stopsAll: number;
};

// 한 분만 든 지표 → 남길 숫자
export function snapshotOf(m: Metrics): ElderSnapshot {
  return {
    stayed: m.stayed > 0,
    quit: m.quitEarly > 0,
    reached: m.answer.reached,
    selfAnswered: m.answer.selfAnswered,
    senderAnswered: m.answer.senderAnswered,
    initiated: m.initiated > 0,
    star: m.star.count,
    starReasons: Object.fromEntries(m.star.reasons),
    hollowStar: m.hollowStar,
    doubleStar: m.doubleStar,
    guardianSent: m.guardian.sent,
    guardianFollowed: m.guardian.followed,
    stopsMonth: m.stops.month,
    stopsAll: m.stops.all,
  };
}

// 지운 분 숫자를 더한다. 기간 안에 지운 분은 '그만두신 분'으로 센다 (첫 두 달 안이면 그만두기 규칙에도).
export function withDeleted(
  m: Metrics,
  deletions: { deleted_on: string; snapshot: Partial<Record<PeriodKey, ElderSnapshot>> }[],
  period: PeriodKey,
) {
  const { from, to } = PERIODS[period];
  const firstMonths = new Set(m.months.slice(0, GOAL.quitMonths));
  const out = {
    ...m,
    answer: { ...m.answer },
    star: { count: m.star.count, reasons: new Map(m.star.reasons) },
    guardian: { ...m.guardian },
    stops: { ...m.stops },
    deleted: 0,
  };
  for (const d of deletions) {
    const s = d.snapshot[period];
    if (!s) continue;
    out.deleted++;
    const during = inRange(d.deleted_on, from, to);
    if (during) {
      if (s.quit || firstMonths.has(d.deleted_on.slice(0, 7))) out.quitEarly++;
    } else {
      if (s.stayed) out.stayed++;
      if (s.quit) out.quitEarly++;
    }
    out.answer.reached += s.reached;
    out.answer.selfAnswered += s.selfAnswered;
    out.answer.senderAnswered += s.senderAnswered;
    if (s.initiated) out.initiated++;
    out.star.count += s.star;
    for (const [k, n] of Object.entries(s.starReasons)) {
      out.star.reasons.set(k, (out.star.reasons.get(k) ?? 0) + n);
    }
    out.hollowStar += s.hollowStar;
    out.doubleStar += s.doubleStar;
    out.guardian.sent += s.guardianSent;
    out.guardian.followed += s.guardianFollowed;
    out.stops.month += s.stopsMonth;
    out.stops.all += s.stopsAll;
  }
  out.answer.rate = out.answer.reached > 0 ? out.answer.selfAnswered / out.answer.reached : null;
  out.goalsMet = goalsMet(out);
  return out;
}
