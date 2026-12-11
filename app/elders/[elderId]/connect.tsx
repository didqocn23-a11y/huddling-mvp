import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { CreateCodeButton, RevokeButton } from "./connect-buttons";

// "2026-12-12T05:30:00Z" → "12월 12일 오후 2:30" (한국 시간)
function formatKst(iso: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

// 지금 접속한 사이트 주소 (예: http://localhost:3000, https://○○.vercel.app)
async function getOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

// 어르신 한 분의 '어르신 휴대폰 연결' 칸 (S9)
export async function ConnectSection({ elderId }: { elderId: string }) {
  // 내 어르신 것만 보인다. 걸러 내는 일은 DB 권한(RLS)이 한다.
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const [{ data: codes, error: codeError }, { data: devices, error: deviceError }] =
    await Promise.all([
      supabase
        .from("connect_codes")
        .select("code, expires_at")
        .eq("elder_id", elderId)
        .is("used_at", null)
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(1),
      supabase
        .from("elder_devices")
        .select("id, created_at, last_seen_at")
        .eq("elder_id", elderId)
        .is("revoked_at", null)
        .order("created_at", { ascending: true }),
    ]);

  const code = codes?.[0];
  const appUrl = `${await getOrigin()}/a`;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-bold">어르신 휴대폰 연결</h2>
      <p className="text-sm text-gray-600">
        처음 만날 때 어르신 휴대폰 크롬에서{" "}
        <span data-testid="elder-app-url" className="font-mono">
          {appUrl}
        </span>{" "}
        을 열고, 아래 코드 6자리를 함께 넣어 주세요.
      </p>

      {codeError || deviceError ? (
        <p role="alert" className="text-red-700">
          연결 정보를 불러오지 못했어요. (오류 코드:{" "}
          {(codeError ?? deviceError)?.code ?? "없음"})
        </p>
      ) : (
        <>
          {code && (
            <div className="rounded border border-gray-300 p-3">
              <p data-testid="connect-code" className="font-mono text-3xl tracking-[0.3em]">
                {code.code}
              </p>
              <p className="text-sm text-gray-600">
                {formatKst(code.expires_at)}까지 · 한 번만 쓸 수 있어요
              </p>
            </div>
          )}
          <CreateCodeButton elderId={elderId} hasCode={Boolean(code)} />

          <h3 className="font-medium">연결된 휴대폰</h3>
          {devices && devices.length > 0 ? (
            <ul
              data-testid="device-list"
              className="flex flex-col divide-y divide-gray-200 rounded border border-gray-300"
            >
              {devices.map((device, i) => (
                <li key={device.id} className="flex items-center justify-between gap-2 p-3">
                  <span className="text-sm">
                    휴대폰 {i + 1} · {formatKst(device.created_at)} 연결
                    {device.last_seen_at && ` · 마지막으로 연 때 ${formatKst(device.last_seen_at)}`}
                  </span>
                  <RevokeButton deviceId={device.id} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-gray-600">아직 연결된 휴대폰이 없어요.</p>
          )}
        </>
      )}
    </section>
  );
}
