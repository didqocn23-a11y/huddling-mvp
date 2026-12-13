import "server-only";
import { createClient, getCurrentUser } from "./supabase/server";
import { isUuid } from "./form";

export { isUuid, readFormValues, withCode } from "./form";

export const LOGIN_AGAIN = "다시 로그인해 주세요.";

// 서버 함수 앞머리: 로그인 확인 + ID 모양 확인.
// 서버 함수는 화면 밖에서도 불릴 수 있으니, 화면에서 확인했어도 여기서 다시 확인한다.
export async function requireUser(id?: { value: string; badMessage: string }) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, message: LOGIN_AGAIN };
  if (id && !isUuid(id.value)) return { ok: false as const, message: id.badMessage };
  return { ok: true as const, user };
}

// 내 것 한 줄을 고친다. 내 것이 아니면 DB 권한(RLS) 때문에 바뀌는 줄이 없으니,
// '바뀐 줄이 없음'을 '바꿀 수 없음'으로 본다.
// onlyIfNull: 그 칸이 비어 있을 때만 고친다 (예: 아직 안 끊긴 기기만)
export async function updateOwned(
  table: string,
  id: string,
  changes: Record<string, unknown>,
  onlyIfNull?: string,
) {
  const supabase = await createClient();
  let query = supabase.from(table).update(changes).eq("id", id);
  if (onlyIfNull) query = query.is(onlyIfNull, null);
  const { data, error } = await query.select("id");
  return { updated: !error && Boolean(data && data.length > 0), error };
}
