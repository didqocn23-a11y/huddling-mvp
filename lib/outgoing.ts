// 그날 나갈 '다음 날 묻는 문자'를 계산한다 (S7 미리 보기, S8 발송이 같이 쓴다).
// DB를 읽지 않는 순수 계산이다. 읽어 온 값을 넘겨받는다.

import { elderAskBody, findForbidden, pickGreeting } from "./messages";
import { addDays, occurrenceForDay, statusOn, TIMELINE } from "./schedule";

// 어르신께 묻는 문자 종류. 하루 한 통에 처음 묻기와 3일째 다시 묻기를 묶는다 (S16).
// 다시 묻기만 있는 날은 'ask_d3', 하나라도 처음 묻기가 있으면 'ask_d1'.
export const ASK_KINDS = ["ask_d1", "ask_d3"] as const;

// 어르신께 묻는 물음 종류인가 (지정인 문자·마지막 날 물음 등은 아님)
export const isAskKind = (kind: string) => (ASK_KINDS as readonly string[]).includes(kind);
// 어르신께 실제로 보낸 물음인가 (닿았든 안 닿았든. 미리 보기·보내는 중은 아님)
export const isSentElderAsk = (m: { kind: string; guardian_id: string | null; status: string }) =>
  isAskKind(m.kind) && m.guardian_id === null && (m.status === "sent" || m.status === "failed");

type Elder = {
  id: string;
  call_name: string;
  contact_time: string;
  status: string;
  paused_month?: string | null;
};
type Item = {
  id: string;
  elder_id: string;
  name: string;
  institution: string;
  repeat: string;
  due_day: number;
  due_month: number | null;
  kind: string; // 항목 종류 (D25)
};
type Greeting = { id: string; item_kind: string | null; text: string };
// 이미 저장된 회차 (상태를 보려고)
type KnownOccurrence = { item_id: string; due_date: string; state: string };

export type AskPreview = {
  elderId: string;
  elderName: string;
  sendDate: string;
  sendTime: string; // "HH:MM"
  kind: (typeof ASK_KINDS)[number];
  items: {
    itemId: string;
    name: string;
    institution: string;
    dueDate: string;
    d0: string;
    reask: boolean; // 3일째 다시 여쭘 (S16)
  }[];
  greetingLineId: string | null;
  body: string;
  forbidden: string[];
};

// 날짜를 숫자로 (안부 문장을 날마다 돌려 쓰는 데 쓴다)
function dayNumber(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return h;
}

export function buildAskD1Previews(input: {
  date: string;
  elders: Elder[];
  items: Item[];
  holidays: Set<string>;
  greetings: Greeting[];
  // 어르신마다 바로 전에 보낸 안부 문장 ID
  lastGreetingByElder: Map<string, string>;
  // 저장된 회차 (그날 앞뒤 회차가 들어 있으면 된다). 답한 회차는 다시 묻지 않는다.
  occurrences: KnownOccurrence[];
  // 오늘 (아직 안 온 날의 다시 묻기를 '답이 없으면'으로 미리 보여 주려고)
  today: string;
  // 이미 보냈거나 보내는 중인 문자에 묶인 회차 "보낸날|항목ID|나가는날".
  // 그 뒤에 답했어도 보낸 문자는 목록에서 사라지지 않게 그대로 둔다.
  locked?: Set<string>;
}): AskPreview[] {
  const known = new Map(input.occurrences.map((o) => [`${o.item_id}|${o.due_date}`, o.state]));
  const previews: AskPreview[] = [];

  for (const elder of input.elders) {
    // 그날 '진행 중'인 어르신에게만 묻는다 (decisions D12, S14: 이번 달만 쉬면 다음 달부터 다시)
    if (statusOn(elder, input.date) !== "active") continue;

    const elderItems = input.items.filter((item) => item.elder_id === elder.id);
    const hits = [
      // D+1 처음 묻기. 그 전에 답이 기록됐으면(발신인 대신 기록) 묻지 않는다 (D10)
      ...elderItems.map((item) => {
        const occ = occurrenceForDay(item, input.date, TIMELINE.askFirst, input.holidays);
        if (!occ) return null;
        const key = `${item.id}|${occ.dueDate}`;
        const state = known.get(key);
        const sent = input.locked?.has(`${input.date}|${key}`);
        if (!sent && state && state !== "pending") return null;
        return { item, ...occ, reask: false };
      }),
      // D+3 다시 묻기: 답이 없거나 '아직 안 냈어요'·'모르겠어요'인 회차 (S16, PRD 3장 시점표, 12/14 사용자 결정).
      // '나갔어요'면 끝이라 묻지 않는다.
      // 저장된 회차가 없으면 D+1이 아직 안 온 경우만 '답이 없으면'으로 미리 보여 준다.
      ...elderItems.map((item) => {
        const occ = occurrenceForDay(item, input.date, TIMELINE.askAgain, input.holidays);
        if (!occ) return null;
        const key = `${item.id}|${occ.dueDate}`;
        const state = known.get(key);
        const sent = input.locked?.has(`${input.date}|${key}`);
        if (sent) return { item, ...occ, reask: true };
        if (input.date < input.today) return null; // 지난날인데 보낸 문자에 없으면 안 물은 것
        const open = state === "pending" || state === "unpaid";
        if (state ? !open : addDays(occ.d0, TIMELINE.askFirst) < input.today) {
          return null;
        }
        return { item, ...occ, reask: true };
      }),
      // D+14 어르신께 다시 (S19, PRD 3장 시점표): 아직 '아직 안 나갔어요'·'모르겠어요'로 남은 회차만.
      // 답이 없는 회차는 '답 없음' 갈래라 다시 묻지 않는다 (PRD: 그 뒤엔 마지막 날 질문만).
      ...elderItems.map((item) => {
        const occ = occurrenceForDay(item, input.date, TIMELINE.guardianSecond, input.holidays);
        if (!occ) return null;
        const key = `${item.id}|${occ.dueDate}`;
        if (input.locked?.has(`${input.date}|${key}`)) return { item, ...occ, reask: true };
        if (input.date < input.today) return null;
        return known.get(key) === "unpaid" ? { item, ...occ, reask: true } : null;
      }),
    ]
      .filter((x) => x !== null)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (hits.length === 0) continue;

    const greeting = pickGreeting(
      input.greetings,
      hits[0].item.kind,
      dayNumber(input.date) + hash(elder.id),
      input.lastGreetingByElder.get(elder.id) ?? null,
    );
    const askItems = hits.map((h) => ({
      name: h.item.name,
      institution: h.item.institution,
      d0: h.d0,
      kind: h.item.kind,
    }));
    const body = elderAskBody(greeting?.text ?? "", askItems, input.date).trim();

    previews.push({
      elderId: elder.id,
      elderName: elder.call_name,
      sendDate: input.date,
      sendTime: String(elder.contact_time).slice(0, 5),
      kind: hits.every((h) => h.reask) ? "ask_d3" : "ask_d1",
      items: hits.map((h) => ({
        itemId: h.item.id,
        name: h.item.name,
        institution: h.item.institution,
        dueDate: h.dueDate,
        d0: h.d0,
        reask: h.reask,
      })),
      greetingLineId: greeting?.id ?? null,
      body,
      forbidden: findForbidden(body),
    });
  }

  return previews.sort((a, b) => a.sendTime.localeCompare(b.sendTime));
}
