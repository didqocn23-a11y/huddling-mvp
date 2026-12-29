import type { SupabaseClient } from "@supabase/supabase-js";
import { many } from "./form";

// 안부 알림이 가기 전에 남은 일 (D40). 순서대로 하나만 보여 준다.
// - item: 매달 나가는 돈이 하나도 없거나 모두 꺼 둠
// - connect: 연결된 휴대폰이 없음
// - consent: 가족 모드인데 "같이 봐요"에 아직 괜찮다고 안 하심 (그 전에는 물음을 보내지 않는다, lib/send-asks.ts)
// - push: 휴대폰은 연결했는데 '알림 받기'를 한 번도 안 누르심
// 켰다가 끊긴 것(차단·주소 만료)은 여기가 아니라 알림 끊김 줄이 맡는다 (lib/push-health.ts).
export type SetupStep = "item" | "connect" | "consent" | "push";

type Elder = { id: string; family: boolean | null; family_ok_at: string | null };

export async function loadSetupSteps(
  supabase: SupabaseClient,
  elders: Elder[],
): Promise<{ data: Map<string, SetupStep>; error: { message: string; code?: string } | null }> {
  const steps = new Map<string, SetupStep>();
  if (elders.length === 0) return { data: steps, error: null };

  const ids = elders.map((e) => e.id);
  const [items, devices] = await Promise.all([
    supabase.from("items").select("elder_id").eq("active", true).in("elder_id", ids),
    supabase
      .from("elder_devices")
      .select("elder_id, push_off, push_subscriptions(failed_at)")
      .is("revoked_at", null)
      .in("elder_id", ids),
  ]);
  const error = items.error ?? devices.error;
  if (error) return { data: steps, error };

  const withItems = new Set((items.data ?? []).map((i) => i.elder_id));
  for (const elder of elders) {
    const live = (devices.data ?? []).filter((d) => d.elder_id === elder.id);
    if (!withItems.has(elder.id)) steps.set(elder.id, "item");
    else if (live.length === 0) steps.set(elder.id, "connect");
    else if (elder.family && !elder.family_ok_at) steps.set(elder.id, "consent");
    else if (live.every((d) => !d.push_off && many(d.push_subscriptions).length === 0))
      steps.set(elder.id, "push");
  }
  return { data: steps, error: null };
}
