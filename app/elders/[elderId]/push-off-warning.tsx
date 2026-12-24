import { createClient } from "@/lib/supabase/server";
import { nextAskDate, pushOffElders } from "@/lib/push-health";
import { pushOffTodo, todoPushOff } from "@/lib/messages";
import { todayKst } from "@/lib/dates";

// 어르신 상세 맨 위: 알림이 끊긴 분에게만 '오늘'과 같은 두 줄 (G7, 12/24 사용자 "추천으로 해"·UX 검토).
// 버튼은 두지 않는다. 고치는 곳은 아래 휴대폰 칸 하나. 진행 중인 분만 (멈춘 분은 물음이 가지 않음).
export async function PushOffWarning({ elderId }: { elderId: string }) {
  const supabase = await createClient();
  const [off, items, holidays] = await Promise.all([
    pushOffElders(supabase, [elderId]),
    supabase
      .from("items")
      .select("elder_id, repeat, due_day, due_month")
      .eq("active", true)
      .eq("elder_id", elderId),
    supabase.from("holidays").select("date"),
  ]);
  const why = off.data.get(elderId);
  if (!why) return null; // 못 불러오면 조용히 넘어간다 (아래 휴대폰 칸에 상태가 있다)

  const next = nextAskDate(
    items.data ?? [],
    new Set((holidays.data ?? []).map((h) => h.date)),
    todayKst(),
  );
  return (
    <div
      data-testid="detail-push-off"
      className="flex flex-col gap-1 border-l-4 border-gray-900 pl-3"
    >
      <p>{todoPushOff(next)}</p>
      <p className="font-bold">{pushOffTodo(why)}</p>
    </div>
  );
}
