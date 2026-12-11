import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { currentDeviceHash } from "@/lib/elder-device";
import { ConnectForm } from "./connect-form";
import { PushSetup } from "./push-setup";

// 어르신 화면. 로그인 없이 열리고, 연결된 기기만 자기 화면을 본다 (decisions D17·D18).
export default function ElderHome({ searchParams }: PageProps<"/a">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 p-6 text-xl">
      <h1 className="text-3xl font-bold">통장안부</h1>
      <Suspense fallback={<p>불러오는 중…</p>}>
        {searchParams.then(({ connected }) => (
          <ElderContent justConnected={connected === "1"} />
        ))}
      </Suspense>
    </main>
  );
}

async function ElderContent({ justConnected }: { justConnected: boolean }) {
  const deviceHash = await currentDeviceHash();
  let callName: string | null = null;

  if (deviceHash) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("elder_me", { p_token_hash: deviceHash });
    if (error) {
      return (
        <p role="alert" className="text-red-700">
          잠시 뒤에 다시 열어 주세요. (오류 코드: {error.code ?? "없음"})
        </p>
      );
    }
    callName = data?.[0]?.call_name ?? null;
  }

  // 연결 안 된 기기(처음, 끊김, 모르는 기기)는 코드를 넣는다
  if (!callName) return <ConnectForm />;

  return (
    <section className="flex flex-col gap-5">
      {justConnected && (
        <p
          role="status"
          className="rounded-lg border-2 border-green-700 bg-green-50 p-4 text-2xl font-bold text-green-900"
        >
          {callName}님, 연결됐어요
        </p>
      )}
      <p className="text-2xl font-bold">{callName}님, 안녕하세요.</p>
      <p className="rounded-lg bg-gray-100 p-4 text-2xl">오늘은 여쭐 게 없어요.</p>
      <PushSetup />
    </section>
  );
}
