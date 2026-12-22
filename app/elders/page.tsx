import { Suspense } from "react";
import Link from "next/link";
import { createClient, requirePageUser } from "@/lib/supabase/server";
import { maskPhone, STATUS_LABELS } from "@/lib/elders";
import { todayKst } from "@/lib/dates";
import { statusOn } from "@/lib/schedule";
import { createElder } from "./actions";
import { ElderForm } from "./elder-form";
import { ErrorText, SavedText } from "@/components/ui";
import { DELETED_DONE } from "@/lib/messages";

export default function EldersPage({ searchParams }: PageProps<"/elders">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-6">
      <Link href="/today" className="text-sm text-gray-600 underline">
        ← 오늘
      </Link>
      <h1 className="text-xl font-bold">어르신</h1>
      {/* 기록을 지운 뒤 (S22). 누구였는지는 주소에 없다 */}
      <Suspense fallback={null}>
        {searchParams.then(({ deleted }) =>
          deleted === "1" ? (
            <SavedText>{DELETED_DONE}</SavedText>
          ) : null,
        )}
      </Suspense>
      <Suspense fallback={<p>불러오는 중…</p>}>
        <ElderList />
      </Suspense>
      <h2 className="font-bold">새 어르신 등록</h2>
      <ElderForm action={createElder} submitLabel="등록하기" initial={{}} />
    </main>
  );
}

// 내가 등록한 어르신만 보인다. 걸러 내는 일은 DB 권한(RLS)이 한다.
async function ElderList() {
  await requirePageUser();

  const supabase = await createClient();
  const { data: elders, error } = await supabase
    .from("elders")
    .select("id, call_name, phone, status, paused_month")
    .order("created_at", { ascending: true });

  const today = todayKst();

  if (error) {
    return (
      <ErrorText>어르신 목록을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.</ErrorText>
    );
  }

  if (elders.length === 0) {
    return (
      <p className="rounded border border-dashed border-gray-400 p-4 text-gray-600">
        첫 어르신을 등록해 주세요
      </p>
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-gray-200 rounded border border-gray-300">
      {elders.map((elder) => (
        <li key={elder.id}>
          <Link
            href={`/elders/${elder.id}`}
            className="flex justify-between p-3 hover:bg-gray-50"
          >
            <span className="font-medium">{elder.call_name}님</span>
            <span className="text-gray-600">
              {maskPhone(elder.phone)} · {STATUS_LABELS[statusOn(elder, today)] ?? elder.status}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
