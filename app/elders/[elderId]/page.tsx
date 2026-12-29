import { Suspense } from "react";
import Link from "next/link";
import { createClient, requirePageUser } from "@/lib/supabase/server";
import { isUuid } from "@/lib/form";
import { AGE_BANDS, maskPhone, STATUS_LABELS } from "@/lib/elders";
import { ElderRows } from "./elder-rows";
import { ItemsSection } from "./items";
import { GuardiansSection } from "./guardians";
import { PushOffWarning } from "./push-off-warning";
import { ConnectSection } from "./connect";
import { AnswersSection } from "./answers";
import { SETUP_LABEL } from "@/lib/messages";
import { loadSetupSteps } from "@/lib/setup-steps";
import { SetupNote } from "./setup-note";
import { StatusButton } from "./status-button";
import { DeleteElder } from "./delete-elder";
import { todayKst } from "@/lib/dates";
import { statusOn } from "@/lib/schedule";
import { ErrorText } from "@/components/ui";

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
  await requirePageUser();

  // 주소가 ID 모양이 아니면 DB에 묻지 않고 바로 "볼 수 없음"
  if (!isUuid(elderId)) return <NotAllowed />;

  // 내 어르신이 아니면 DB 권한(RLS) 때문에 아무 줄도 오지 않는다.
  const supabase = await createClient();
  const [{ data: elder, error }, { count: guardianCount }] = await Promise.all([
    supabase
      .from("elders")
      .select(
        "id, call_name, sender_label, family, family_title, family_ok_at, paused_month, stopped_at, phone, contact_time, first_notice_days, notify_on_stop, status, age_band, lives_alone, vision_hearing, hide_item_name, sample_consent_date",
      )
      .eq("id", elderId)
      .maybeSingle(),
    supabase
      .from("guardians")
      .select("id", { count: "exact", head: true })
      .eq("elder_id", elderId),
  ]);

  if (error) {
    return (
      <ErrorText>
        어르신 정보를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.
      </ErrorText>
    );
  }
  if (!elder) return <NotAllowed />;

  const contactTime = String(elder.contact_time).slice(0, 5);
  const status = statusOn(elder, todayKst());
  const setupStep = (await loadSetupSteps(supabase, [elder])).data.get(elder.id);
  const ageLabel =
    AGE_BANDS.find((band) => band.value === elder.age_band)?.label ?? "모름";
  const marks = [
    elder.lives_alone ? "혼자 사심" : null,
    elder.vision_hearing ? "눈·귀 불편" : null,
  ].filter(Boolean);

  return (
    <>
      <h1 className="text-xl font-bold">{elder.call_name} 님</h1>
      {/* 시작 전이면 다음에 할 일 한 가지, 시작한 뒤면 알림이 끊겼을 때만 (D40) */}
      {status === "active" && (
        setupStep ? <SetupNote step={setupStep} /> : <PushOffWarning elderId={elder.id} />
      )}
      <ElderRows
        elderId={elder.id}
        values={{
          call_name: elder.call_name,
          sender_label: elder.sender_label ?? "",
          family_title: elder.family_title ?? "",
          contact_time: contactTime,
          first_notice_days: elder.first_notice_days,
          notify_on_stop: elder.notify_on_stop,
          age_band: elder.age_band ?? "",
          lives_alone: elder.lives_alone,
          vision_hearing: elder.vision_hearing,
        }}
        shown={{
          call_name: elder.call_name,
          phone: maskPhone(elder.phone),
          contact_time: contactTime,
          first_notice_days: elder.first_notice_days === 14 ? "2주" : "1주",
          notify_on_stop: elder.notify_on_stop ? "예" : "아니요",
          sender_label: elder.sender_label ?? "없음",
          family_title: elder.family_title ?? "없음",
          marks: `${ageLabel}${marks.length > 0 ? ` · ${marks.join(" · ")}` : ""}`,
        }}
        hasGuardian={(guardianCount ?? 0) > 0}
        family={elder.family === true}
        statusCell={
          <span className="flex flex-wrap items-center gap-2">
            {status === "active" && setupStep ? SETUP_LABEL : (STATUS_LABELS[status] ?? status)}
            {/* 진행 중이면 멈추기, 쉼·멈춤이면 다시 시작: 한 줄에 버튼 하나 (D12, 12/24) */}
            <StatusButton elderId={elder.id} active={status === "active"} />
          </span>
        }
      />

      <AnswersSection elderId={elder.id} />

      <ItemsSection elderId={elder.id} />

      <GuardiansSection elder={elder} />

      <ConnectSection
        elderId={elder.id}
        family={elder.family === true}
        waitingConsent={elder.family === true && !elder.family_ok_at}
      />

      {/* 무거운 버튼은 멀리: 맨 아래 따로 (S22, 가이드라인 2-5) */}
      <DeleteElder elderId={elder.id} callName={elder.call_name} />
    </>
  );
}

function NotAllowed() {
  return <p className="rounded border p-3">볼 수 없는 어르신이에요</p>;
}
