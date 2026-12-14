// 그날 나갈 '다음 날 묻는 문자'를 계산한다 (S7 미리 보기, S8 발송이 같이 쓴다).
// DB를 읽지 않는 순수 계산이다. 읽어 온 값을 넘겨받는다.

import { elderAskBody, findForbidden, pickGreeting } from "./messages";
import { occurrenceForDay, statusOn, TIMELINE } from "./schedule";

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

export type AskPreview = {
  elderId: string;
  elderName: string;
  sendDate: string;
  sendTime: string; // "HH:MM"
  items: { itemId: string; name: string; institution: string; dueDate: string; d0: string }[];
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
}): AskPreview[] {
  const previews: AskPreview[] = [];

  for (const elder of input.elders) {
    // 그날 '진행 중'인 어르신에게만 묻는다 (decisions D12, S14: 이번 달만 쉬면 다음 달부터 다시)
    if (statusOn(elder, input.date) !== "active") continue;

    const hits = input.items
      .filter((item) => item.elder_id === elder.id)
      .map((item) => {
        const occ = occurrenceForDay(item, input.date, TIMELINE.askFirst, input.holidays);
        return occ ? { item, ...occ } : null;
      })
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
    const body = elderAskBody(greeting?.text ?? "", askItems).trim();

    previews.push({
      elderId: elder.id,
      elderName: elder.call_name,
      sendDate: input.date,
      sendTime: String(elder.contact_time).slice(0, 5),
      items: hits.map((h) => ({
        itemId: h.item.id,
        name: h.item.name,
        institution: h.item.institution,
        dueDate: h.dueDate,
        d0: h.d0,
      })),
      greetingLineId: greeting?.id ?? null,
      body,
      forbidden: findForbidden(body),
    });
  }

  return previews.sort((a, b) => a.sendTime.localeCompare(b.sendTime));
}
