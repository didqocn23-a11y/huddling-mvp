import { createAdminClient } from "@/lib/supabase/admin";
import { sendDueAsks } from "@/lib/send-asks";

// S11. Supabase(pg_cron)가 10분마다 부르는 주소.
// 로그인한 사람이 없으므로, 붙여 온 비밀 값이 DB 금고의 값과 같을 때만 실행한다.
// 돌려주는 것은 숫자 요약뿐이다 (이름·문안 없음).
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const secret = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!/^[0-9a-f]{64}$/.test(secret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let db;
  try {
    db = createAdminClient();
  } catch {
    return Response.json({ error: "server_key_missing" }, { status: 500 });
  }

  const { data: ok, error } = await db.rpc("check_cron_secret", { p_secret: secret });
  if (error) return Response.json({ error: "check_failed" }, { status: 500 });
  if (ok !== true) return Response.json({ error: "unauthorized" }, { status: 401 });

  try {
    const summary = await sendDueAsks(db);
    // 하루 한 번(한국 시간 새벽 3시대 첫 실행) 오래된 기록을 지운다 (12/23 보안 검토). 실패해도 보내기는 그대로
    let purged: unknown = null;
    const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
    if (kst.getUTCHours() === 3 && kst.getUTCMinutes() < 10) {
      const { data, error: purgeError } = await db.rpc("purge_old_records", { p_days: 120 });
      purged = purgeError ? { error: purgeError.code ?? "unknown" } : data;
    }
    return Response.json({ ...summary, purged });
  } catch (e) {
    const code = (e as { code?: string })?.code ?? "unknown";
    return Response.json({ error: "send_failed", code }, { status: 500 });
  }
}
