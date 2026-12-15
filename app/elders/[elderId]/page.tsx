import { Suspense } from "react";
import Link from "next/link";
import { createClient, requirePageUser } from "@/lib/supabase/server";
import { isUuid } from "@/lib/form";
import { AGE_BANDS, maskPhone, STATUS_LABELS } from "@/lib/elders";
import { updateElder } from "../actions";
import { ElderForm } from "../elder-form";
import { ItemsSection } from "./items";
import { GuardiansSection } from "./guardians";
import { ConnectSection } from "./connect";
import { AnswersSection } from "./answers";
import { ResumeButton } from "./resume-button";
import { todayKst } from "@/lib/dates";
import { statusOn } from "@/lib/schedule";
import { ErrorText, SavedText } from "@/components/ui";

export default function ElderPage({ params, searchParams }: PageProps<"/elders/[elderId]">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-6">
      <Link href="/elders" className="text-sm text-gray-600 underline">
        ← 어르신 목록
      </Link>
      <Suspense fallback={<p>불러오는 중…</p>}>
        {Promise.all([params, searchParams]).then(([{ elderId }, query]) => (
          <ElderDetail elderId={elderId} editing={query.edit === "1"} saved={query.saved === "1"} />
        ))}
      </Suspense>
    </main>
  );
}

async function ElderDetail({
  elderId,
  editing,
  saved,
}: {
  elderId: string;
  editing: boolean;
  saved: boolean;
}) {
  await requirePageUser();

  // 주소가 ID 모양이 아니면 DB에 묻지 않고 바로 "볼 수 없음"
  if (!isUuid(elderId)) return <NotAllowed />;

  // 내 어르신이 아니면 DB 권한(RLS) 때문에 아무 줄도 오지 않는다.
  const supabase = await createClient();
  const { data: elder, error } = await supabase
    .from("elders")
    .select(
      "id, call_name, sender_label, paused_month, stopped_at, phone, contact_time, first_notice_days, notify_on_stop, status, age_band, lives_alone, vision_hearing, hide_item_name, sample_consent_date",
    )
    .eq("id", elderId)
    .maybeSingle();

  if (error) {
    return <ErrorText>어르신 정보를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.</ErrorText>;
  }
  if (!elder) return <NotAllowed />;

  const contactTime = String(elder.contact_time).slice(0, 5);
  const status = statusOn(elder, todayKst());
  const ageLabel = AGE_BANDS.find((band) => band.value === elder.age_band)?.label ?? "모름";
  const marks = [
    elder.lives_alone ? "혼자 사심" : null,
    elder.vision_hearing ? "눈·귀 불편" : null,
  ].filter(Boolean);

  return (
    <>
      {/* 고치기는 이름 바로 옆에 (12/15 사용자: 직관적으로). 누르면 그 자리에서 고친다. */}
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-bold">{elder.call_name}님</h1>
        {editing ? (
          <Link href={`/elders/${elder.id}`} className="text-sm underline">
            취소
          </Link>
        ) : (
          <Link href={`/elders/${elder.id}?edit=1`} className="text-sm underline">
            고치기
          </Link>
        )}
      </div>
      {saved && !editing && <SavedText>고친 내용을 저장했어요.</SavedText>}
      {editing ? (
        <>
          <ElderForm
            action={updateElder.bind(null, elder.id)}
            submitLabel="저장하기"
            phoneHint={`바꿀 때만 입력 (지금 ${maskPhone(elder.phone)})`}
            initial={{
              call_name: elder.call_name,
              sender_label: elder.sender_label ?? "",
              contact_time: contactTime,
              first_notice_days: String(elder.first_notice_days),
              notify_on_stop: elder.notify_on_stop ? "yes" : "no",
              age_band: elder.age_band ?? "",
              lives_alone: elder.lives_alone ? "on" : "",
              vision_hearing: elder.vision_hearing ? "on" : "",
            }}
          />
        </>
      ) : (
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
          <dt className="text-gray-600">내 이름</dt>
          <dd>{elder.sender_label ?? "없음"}</dd>
          <dt className="text-gray-600">상태</dt>
          <dd className="flex flex-wrap items-center gap-2">
            {STATUS_LABELS[status] ?? status}
            {/* 다시 시작은 발신인만 (decisions D12) */}
            {status !== "active" && <ResumeButton elderId={elder.id} />}
          </dd>
          <dt className="text-gray-600">실험 표시</dt>
          <dd>
            {ageLabel}
            {marks.length > 0 ? ` · ${marks.join(" · ")}` : ""}
          </dd>
        </dl>
      )}

      <AnswersSection elderId={elder.id} />

      <ItemsSection elderId={elder.id} />

      <GuardiansSection elder={elder} />

      <ConnectSection elderId={elder.id} />
    </>
  );
}

function NotAllowed() {
  return <p className="rounded border p-3">볼 수 없는 어르신이에요</p>;
}
