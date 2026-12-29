import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import {
  CreateCodeButton,
  RevokeButton,
  TestPushButton,
} from "./connect-buttons";
import { ErrorText } from "@/components/ui";
import { withCode } from "@/lib/form";
import { formatDateTimeKst } from "@/lib/dates";
import {
  CONNECT_ADD_HOME,
  CONNECT_AFTER,
  CONNECT_AFTER_FAMILY,
  CONNECT_ALLOW_TOGETHER,
  CONNECT_ANOTHER,
  CONNECT_IPHONE,
  DEVICE_PUSH_STATUS,
} from "@/lib/messages";

// 지금 접속한 사이트 주소 (예: http://localhost:3000, https://○○.vercel.app)
async function getOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

// 어르신 한 분의 '어르신 휴대폰 연결' 칸 (S9)
export async function ConnectSection({
  elderId,
  family,
  waitingConsent,
}: {
  elderId: string;
  family: boolean;
  waitingConsent: boolean; // 가족 모드에서 아직 괜찮다고 안 하심 (D40)
}) {
  // 내 어르신 것만 보인다. 걸러 내는 일은 DB 권한(RLS)이 한다.
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const [
    { data: codes, error: codeError },
    { data: devices, error: deviceError },
    { data: subs, error: subError },
  ] = await Promise.all([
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
      .select("id, created_at, last_seen_at, push_off")
      .eq("elder_id", elderId)
      .is("revoked_at", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("push_subscriptions")
      .select("device_id, failed_at")
      .eq("elder_id", elderId),
  ]);

  // 기기마다 알림 상태. '오늘'(lib/push-health.ts)과 같은 순서: 닿음 → 차단 → 못 켬 → 안 닿음 → 안 켬 (12/24 UX 검토)
  function pushStatus(device: { id: string; push_off: string | null }) {
    if (waitingConsent) return "consent" as const;
    const mine = (subs ?? []).filter((s) => s.device_id === device.id);
    if (mine.some((s) => !s.failed_at)) return "on" as const;
    if (device.push_off === "denied") return "denied" as const;
    if (device.push_off === "unsupported") return "unsupported" as const;
    return mine.length > 0 ? ("gone" as const) : ("none" as const);
  }

  const code = codes?.[0];
  const appUrl = `${await getOrigin()}/a`;

  const hasDevice = Boolean(devices && devices.length > 0);

  // 코드 안내·코드·만들기 버튼 (연결된 휴대폰이 있으면 아래에 접어 둔다, 12/23 UX 검토)
  const codePart = (
    <>
      <p className="text-sm text-gray-600">
        {family ? "함께 계실 때 그분" : "처음 만날 때 어르신"} 휴대폰 크롬에서{" "}
        <span data-testid="elder-app-url" className="font-mono">
          {appUrl}
        </span>{" "}
        주소를 열고, 아래 코드 6자리를 함께 넣어 주세요. {CONNECT_ADD_HOME}
      </p>
      <p className="text-sm text-gray-600">{CONNECT_IPHONE}</p>
      <p className="text-sm font-medium">
        {family ? CONNECT_AFTER_FAMILY : CONNECT_AFTER}
      </p>
      <p className="text-sm font-medium">{CONNECT_ALLOW_TOGETHER}</p>
      {code && (
        <div className="rounded border border-gray-300 p-3">
          <p
            data-testid="connect-code"
            className="font-mono text-3xl tracking-[0.3em]"
          >
            {code.code}
          </p>
          <p className="text-sm text-gray-600">
            {formatDateTimeKst(code.expires_at)}까지 · 한 번만 쓸 수 있어요
          </p>
        </div>
      )}
      <CreateCodeButton elderId={elderId} hasCode={Boolean(code)} />
    </>
  );

  if (codeError || deviceError || subError) {
    return (
      <section id="connect" className="flex flex-col gap-3">
        <h2 className="font-bold">어르신 휴대폰 연결</h2>
        <ErrorText>
          {withCode(
            "연결 정보를 불러오지 못했어요.",
            codeError ?? deviceError ?? subError,
          )}
        </ErrorText>
      </section>
    );
  }

  return (
    <section id="connect" className="flex flex-col gap-3">
      <h2 className="font-bold">어르신 휴대폰 연결</h2>
      {!hasDevice && codePart}

      <h3 className="font-medium">연결된 휴대폰</h3>
      {devices && devices.length > 0 ? (
        <ul
          data-testid="device-list"
          className="flex flex-col divide-y divide-line rounded-xl border border-line"
        >
          {devices.map((device, i) => {
            const push = pushStatus(device);
            return (
              <li
                key={device.id}
                className="flex items-start justify-between gap-2 p-3"
              >
                <div className="flex flex-col gap-1">
                  <span className="text-sm">
                    휴대폰 {i + 1} · {formatDateTimeKst(device.created_at)} 연결
                    {device.last_seen_at &&
                      ` · 마지막으로 연 때 ${formatDateTimeKst(device.last_seen_at)}`}
                  </span>
                  <span
                    data-testid="push-status"
                    className="text-sm font-medium"
                  >
                    {DEVICE_PUSH_STATUS[push]}
                  </span>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {push === "on" && <TestPushButton deviceId={device.id} />}
                  <RevokeButton deviceId={device.id} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-gray-600">아직 연결된 휴대폰이 없어요.</p>
      )}

      {hasDevice && (
        // 코드를 막 만들었으면 펼친 채로 (코드가 보여야 한다)
        <details open={Boolean(code)} className="flex flex-col gap-3">
          <summary className="cursor-pointer list-none rounded border border-gray-400 px-3 py-2 active:bg-gray-200 [&::-webkit-details-marker]:hidden">
            {CONNECT_ANOTHER}
          </summary>
          <div className="mt-3 flex flex-col gap-3">{codePart}</div>
        </details>
      )}
    </section>
  );
}
