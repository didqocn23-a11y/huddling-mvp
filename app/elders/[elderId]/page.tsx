import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { AGE_BANDS, maskPhone, STATUS_LABELS } from "@/lib/elders";
import { updateElder } from "../actions";
import { ElderForm } from "../elder-form";
import { ItemsSection } from "./items";
import { GuardiansSection } from "./guardians";
import { ConnectSection } from "./connect";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ElderPage({ params }: PageProps<"/elders/[elderId]">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-6">
      <Link href="/elders" className="text-sm text-gray-600 underline">
        ← 어르신 목록
      </Link>
      <Suspense fallback={<p>불러오는 중…</p>}>
        {params.then(({ elderId }) => (
          <ElderDetail elderId={elderId} />
        ))}
      </Suspense>
    </main>
  );
}

async function ElderDetail({ elderId }: { elderId: string }) {
  // proxy.ts가 먼저 막지만, 화면에서도 한 번 더 확인한다.
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // 주소가 ID 모양이 아니면 DB에 묻지 않고 바로 "볼 수 없음"
  if (!UUID_PATTERN.test(elderId)) return <NotAllowed />;

  // 내 어르신이 아니면 DB 권한(RLS) 때문에 아무 줄도 오지 않는다.
  const supabase = await createClient();
  const { data: elder, error } = await supabase
    .from("elders")
    .select(
      "id, call_name, phone, contact_time, first_notice_days, notify_on_stop, status, age_band, lives_alone, vision_hearing, hide_item_name, sample_consent_date",
    )
    .eq("id", elderId)
    .maybeSingle();

  if (error) {
    return (
      <p role="alert" className="text-red-700">
        어르신 정보를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.
      </p>
    );
  }
  if (!elder) return <NotAllowed />;

  const contactTime = String(elder.contact_time).slice(0, 5);
  const ageLabel =
    AGE_BANDS.find((band) => band.value === elder.age_band)?.label ?? "모름";
  const marks = [
    elder.lives_alone ? "혼자 사심" : null,
    elder.vision_hearing ? "눈·귀 불편" : null,
  ].filter(Boolean);

  return (
    <>
      <h1 className="text-xl font-bold">{elder.call_name}님</h1>
      <dl
        data-testid="elder-summary"
        className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 rounded border border-gray-300 p-3"
      >
        <dt className="text-gray-600">전화번호</dt>
        <dd>{maskPhone(elder.phone)}</dd>
        <dt className="text-gray-600">연락 편한 시간</dt>
        <dd>{contactTime}</dd>
        <dt className="text-gray-600">지정인 첫 알림</dt>
        <dd>{elder.first_notice_days === 14 ? "2주" : "1주"}</dd>
        <dt className="text-gray-600">멈추면 지정인 알림</dt>
        <dd>{elder.notify_on_stop ? "예" : "아니오"}</dd>
        <dt className="text-gray-600">상태</dt>
        <dd>{STATUS_LABELS[elder.status] ?? elder.status}</dd>
        <dt className="text-gray-600">실험 표시</dt>
        <dd>
          {ageLabel}
          {marks.length > 0 ? ` · ${marks.join(" · ")}` : ""}
        </dd>
      </dl>

      <ItemsSection elderId={elder.id} />

      <GuardiansSection elder={elder} />

      <ConnectSection elderId={elder.id} />

      <h2 className="font-bold">고치기</h2>
      <ElderForm
        action={updateElder.bind(null, elder.id)}
        submitLabel="저장하기"
        phoneHint={`바꿀 때만 입력 (지금 ${maskPhone(elder.phone)})`}
        initial={{
          call_name: elder.call_name,
          contact_time: contactTime,
          first_notice_days: String(elder.first_notice_days),
          notify_on_stop: elder.notify_on_stop ? "yes" : "no",
          age_band: elder.age_band ?? "",
          lives_alone: elder.lives_alone ? "on" : "",
          vision_hearing: elder.vision_hearing ? "on" : "",
        }}
      />
    </>
  );
}

function NotAllowed() {
  return (
    <p className="rounded border border-red-600 bg-red-50 p-3 text-red-800">
      볼 수 없는 어르신이에요
    </p>
  );
}
