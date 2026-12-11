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
    return Response.json(summary);
  } catch (e) {
    const code = (e as { code?: string })?.code ?? "unknown";
    return Response.json({ error: "send_failed", code }, { status: 500 });
  }
}
