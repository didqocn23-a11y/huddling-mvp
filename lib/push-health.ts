import type { SupabaseClient } from "@supabase/supabase-js";
import { TIMELINE, addDays, lastDayOfMonth, occurrenceForDay } from "./schedule";

// G7: 어르신 알림이 끊긴 것을 보내는 날 전에 먼저 안다 (guidelines G7, 12/22 사용자 "추천으로 해")
// - denied: 어르신 화면을 열었는데 휴대폰에서 알림을 '차단'해 두셨음 (설정에서 풀어야 함)
// - unsupported: 그 화면(브라우저)에서는 알림을 켤 수 없음
// - gone: 연결된 기기가 없거나, 알림 주소가 없거나, 주소가 모두 '안 닿음'
// 한 번도 연결한 적 없는 분은 넣지 않는다 (아직 연결 전일 뿐) [가정]
export type PushOff = "denied" | "unsupported" | "gone";

export async function pushOffElders(
  supabase: SupabaseClient,
  elderIds: string[],
): Promise<{ data: Map<string, PushOff>; error: { message: string; code?: string } | null }> {
  const result = new Map<string, PushOff>();
  if (elderIds.length === 0) return { data: result, error: null };

  const { data: devices, error } = await supabase
    .from("elder_devices")
    .select("id, elder_id, revoked_at, push_off, push_subscriptions(failed_at)")
    .in("elder_id", elderIds);
  if (error) return { data: result, error };

  const byElder = new Map<string, NonNullable<typeof devices>>();
  for (const d of devices ?? []) {
    byElder.set(d.elder_id, [...(byElder.get(d.elder_id) ?? []), d]);
  }
  for (const [elderId, list] of byElder) {
    const live = list.filter((d) => d.revoked_at === null);
    const reaches = live.some((d) =>
      ((d.push_subscriptions ?? []) as { failed_at: string | null }[]).some(
        (s) => s.failed_at === null,
      ),
    );
    if (reaches) continue;
    // 연결된 기기가 알려 온 까닭이 있으면 그것 ('차단'이 먼저)
    const reasons = live.map((d) => d.push_off).filter(Boolean);
    result.set(
      elderId,
      reasons.includes("denied") ? "denied" : reasons.includes("unsupported") ? "unsupported" : "gone",
    );
  }
  return { data: result, error: null };
}

// 발신인이 '도와주세요' 알림을 받을 곳이 하나라도 있는가 (12/29).
// 못 불러오면 true: 확인하지 못한 것을 '없다'고 말하지 않는다.
export async function senderPushReady(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("sender_push_subscriptions")
    .select("id")
    .is("failed_at", null)
    .limit(1);
  return Boolean(error) || (data ?? []).length > 0;
}

type AskItem = Parameters<typeof occurrenceForDay>[0] & { elder_id: string };

// 다음에 어르신께 물음이 가는 날 (오늘 포함): 켜진 항목의 다음 날 묻기, 또는 그달 마지막 날 물음 (S20).
// 다시 묻기(D+3)는 답에 따라 달라서 넣지 않는다 [가정]
export function nextAskDate(items: AskItem[], holidays: Set<string>, from: string) {
  const monthEnd = lastDayOfMonth(from);
  for (let date = from; date < monthEnd; date = addDays(date, 1)) {
    if (items.some((item) => occurrenceForDay(item, date, TIMELINE.askFirst, holidays))) {
      return date;
    }
  }
  return monthEnd;
}
