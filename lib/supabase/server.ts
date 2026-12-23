import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

// 서버(화면을 만드는 곳, 서버 함수, 주소 처리)에서 Supabase에 접속할 때 쓴다.
// 주소와 공개 키는 .env.local(배포 시 Vercel 환경 변수)에서만 읽는다.
export async function createClient() {
  // 로그인 확인은 현재 시각으로 만료를 따지므로, 미리 그리기(prefetch) 때가 아니라
  // 실제 요청이 왔을 때만 실행한다.
  await connection();
  const cookieStore = await cookies();

  return createServerClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // 화면을 그리는 중에는 쿠키를 쓸 수 없다. 로그인 상태 갱신은 proxy.ts가 맡는다.
          }
        },
      },
    },
  );
}

// 지금 로그인한 발신인(관리자 포함)을 확인한다. 로그인 안 했으면 null.
export async function getCurrentUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;
  return {
    id: data.claims.sub as string,
    email: (data.claims.email as string | undefined) ?? "",
  };
}

// 발신인 화면용: 로그인 안 했으면 로그인 화면으로 보낸다.
// proxy.ts가 먼저 막지만, 화면에서도 한 번 더 확인한다.
export async function requirePageUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
