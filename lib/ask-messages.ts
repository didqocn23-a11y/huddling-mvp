import type { SupabaseClient } from "@supabase/supabase-js";

// '다음 날 묻기' 문자를 저장할 때 앞뒤로 하는 일 (decisions D8).
// 발신인이 문안을 고칠 때(today/actions.ts)와 정해진 시간에 보낼 때(send-asks.ts)가 같이 쓴다.
// 1) saveOccurrences: 이번 문자로 묻는 회차(항목 × 나가는 날)를 저장한다
// 2) (문자 저장은 부르는 쪽이 한다: 고치기는 '미리 보기', 보내기는 '보내는 중'으로)
// 3) linkOccurrences: 문자와 회차를 묶는다

export type AskItemRef = { itemId: string; dueDate: string; d0: string };

export async function saveOccurrences(
  db: SupabaseClient,
  operatorId: string,
  elderId: string,
  items: AskItemRef[],
) {
  return db
    .from("occurrences")
    .upsert(
      items.map((i) => ({
        operator_id: operatorId,
        elder_id: elderId,
        item_id: i.itemId,
        due_date: i.dueDate,
        d0: i.d0,
      })),
      { onConflict: "item_id,due_date" },
    )
    .select("id");
}

export async function linkOccurrences(
  db: SupabaseClient,
  operatorId: string,
  messageId: string,
  occurrences: { id: string }[],
) {
  return db.from("message_occurrences").upsert(
    occurrences.map((o) => ({
      message_id: messageId,
      occurrence_id: o.id,
      operator_id: operatorId,
    })),
    { onConflict: "message_id,occurrence_id", ignoreDuplicates: true },
  );
}

// 어르신마다 가장 최근에 쓴 안부 문장 ID. 같은 문장을 연달아 쓰지 않으려고 본다.
// rows는 보낸 날이 늦은 것부터 (send_date 내림차순). before가 있으면 그날보다 앞선 것만 본다.
export function lastGreetingByElder(
  rows: { elder_id: string; greeting_line_id: string | null; send_date: string }[],
  before?: string,
) {
  const map = new Map<string, string>();
  for (const row of rows) {
    if (before && row.send_date >= before) continue;
    if (row.greeting_line_id && !map.has(row.elder_id)) {
      map.set(row.elder_id, row.greeting_line_id);
    }
  }
  return map;
}
