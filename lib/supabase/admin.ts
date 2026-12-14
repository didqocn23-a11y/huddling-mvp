import "server-only";
import { createClient } from "@supabase/supabase-js";

// 서버 전용 열쇠로 DB에 접속한다. 로그인한 사람이 없는 10분 주소(S11)와 발신인 도움 알림(lib/sender-push.ts)에서만 쓴다.
// 이 열쇠는 모든 발신인의 기록을 볼 수 있으므로 화면 쪽 코드에서는 절대 쓰지 않는다.
// 값은 Vercel 환경 변수 SUPABASE_SERVICE_ROLE_KEY에만 있다.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("server key missing");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
