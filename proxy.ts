import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { BLOCKED_LOGIN, BLOCKED_SUSPENDED } from "@/lib/action-failure";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/env";

// 로그인 없이 열 수 있는 주소. 나머지는 모두 로그인한 발신인만 본다 (decisions D1·D17).
// /sw.js·/elder.webmanifest는 어르신 웹앱의 알림 프로그램과 앱 정보 파일이다 (S10).
// /api/cron/은 Supabase가 10분마다 부르는 주소다. 로그인 대신 비밀 값을 확인한다 (S11).
// /sender-sw.js는 발신인 '도와주세요' 알림 프로그램이다 (B 묶음). 로그인이 풀려도 알림은 받아야 한다.
const PUBLIC_PATHS = [
  "/login",
  "/auth/callback",
  "/sw.js",
  "/sender-sw.js",
  "/elder.webmanifest",
  "/api/cron/",
];

// 어르신 화면(/a, /a/…)은 로그인 없이 열린다. 연결된 기기인지는 화면이 DB 함수로 확인한다 (D18).
function isElderPath(pathname: string) {
  return pathname === "/a" || pathname.startsWith("/a/");
}

// 모든 주소에 들어가기 전에 실행된다.
// 1) Supabase 로그인 상태(쿠키)를 새로 고친다.
// 2) 로그인 안 한 사람이 발신인 화면에 오면 /login으로 보낸다.
// 3) 정지된 발신인은 /suspended로 보낸다 (S23).
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims);
  const isPublic =
    isElderPath(request.nextUrl.pathname) ||
    PUBLIC_PATHS.some((path) => request.nextUrl.pathname.startsWith(path));

  // 첫 화면(/)은 처음 온 사람을 위한 소개(랜딩)다. 로그인한 발신인은 바로 '오늘'로 보낸다 (12/27).
  if (request.nextUrl.pathname === "/") {
    if (!isLoggedIn) return response;
    const url = request.nextUrl.clone();
    url.pathname = "/today";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (!isLoggedIn && !isPublic) {
    // 버튼(서버 함수)을 눌렀을 때는 로그인 화면으로 돌리지 않고 까닭을 알려, 버튼 옆에 [로그인하기]가 뜨게 한다
    if (request.headers.has("next-action")) return blocked(401, BLOCKED_LOGIN);
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // S23 정지된 발신인: 로그인돼 있어도 발신인 화면을 막고 안내 화면으로 보낸다.
  // 자기 정지 줄만 읽을 수 있다 (RLS). 못 읽으면 막지 않는다 [가정: DB 오류로 모두가 막히지 않게].
  const path = request.nextUrl.pathname;
  if (isLoggedIn && !isPublic && path !== SUSPENDED_PATH) {
    const { data: status } = await supabase
      .from("operator_status")
      .select("suspended_at")
      .eq("operator_id", String(data!.claims.sub))
      .maybeSingle();
    if (status?.suspended_at) {
      if (request.method !== "GET") return blocked(403, BLOCKED_SUSPENDED);
      const url = request.nextUrl.clone();
      url.pathname = SUSPENDED_PATH;
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  return response;
}

const SUSPENDED_PATH = "/suspended";

// 'text/plain' 그대로여야 Next가 이 글을 화면에 넘긴다 (lib/action-failure.ts)
function blocked(status: number, reason: string) {
  return new NextResponse(reason, {
    status,
    headers: { "content-type": "text/plain" },
  });
}

export const config = {
  matcher: [
    // 이미지, 글꼴 같은 파일에는 실행하지 않는다
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
