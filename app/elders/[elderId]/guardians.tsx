import { createClient } from "@/lib/supabase/server";
import { formatKoreanDate } from "@/lib/dates";
import { nextDueDate } from "@/lib/schedule";
import { maskPhone } from "@/lib/elders";
import {
  canNotify,
  MAX_GUARDIANS,
  NEED_SAMPLE_CONSENT,
  relationLabel,
} from "@/lib/guardians";
import { createGuardian } from "./guardian-actions";
import { GuardianConsent } from "./guardian-consent";
import { GuardianDelete } from "./guardian-delete";
import { GuardianForm } from "./guardian-form";
import { SampleConsent } from "./sample-consent";
import { ErrorText } from "@/components/ui";
import { GUARDIAN_ADD_FOLD, GUARDIAN_NONE_NOTE } from "@/lib/messages";

type Elder = {
  id: string;
  call_name: string;
  first_notice_days: number;
  hide_item_name: boolean;
  sample_consent_date: string | null;
};

// 어르신 한 분의 '지정인' 칸: 지정인 목록, 견본 동의, 지정인 넣기
export async function GuardiansSection({ elder }: { elder: Elder }) {
  // 내 지정인·항목만 보인다. 걸러 내는 일은 DB 권한(RLS)이 한다.
  const supabase = await createClient();
  const [{ data: guardians, error }, { data: items }] = await Promise.all([
    supabase
      .from("guardians")
      .select("id, call_name, phone, relation, consent_date")
      .eq("elder_id", elder.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("items")
      .select("name, institution, repeat, due_day, due_month")
      .eq("elder_id", elder.id)
      .eq("active", true)
      .order("created_at", { ascending: true })
      .limit(1),
  ]);

  // 견본은 그 어르신의 첫 항목으로 만든다. 항목이 없으면 예시.
  const item = items?.[0];
  const payment = item
    ? {
        d0: nextDueDate(item),
        institution: item.institution,
        itemName: item.name,
      }
    : { d0: "2027-01-15", institution: "농협", itemName: "관리비" };

  const consented = Boolean(elder.sample_consent_date);
  const full = !error && guardians.length >= MAX_GUARDIANS;

  // 지정인이 0명이고 견본 동의 전이면 접어 둔다. 넣는 중(견본 동의 뒤)이면 펼친 채로 (D35 1단계, 12/23 UX 검토)
  const folded = !error && guardians.length === 0 && !consented;
  const steps = (
    <>
      {/* 1단계: 견본 동의 */}
      <Step
        number={1}
        title="어르신께 견본 보여 드리고 동의받기"
        done={
          consented
            ? `${formatKoreanDate(elder.sample_consent_date!)} 동의하심`
            : null
        }
      >
        <SampleConsent
          elderId={elder.id}
          elderName={elder.call_name}
          days={elder.first_notice_days}
          payment={payment}
          isExample={!item}
          hideItemName={elder.hide_item_name}
          sampleConsentDate={elder.sample_consent_date}
        />
      </Step>

      {/* 2단계: 지정인 넣기 (견본 동의 뒤에만) */}
      <Step
        number={2}
        title="지정인 넣기 (2명까지)"
        done={full ? "2명을 다 넣었어요" : null}
      >
        {error ? null : full ? null : consented ? (
          <GuardianForm action={createGuardian.bind(null, elder.id)} />
        ) : (
          <p data-testid="need-sample-consent" className="rounded border p-3">
            {NEED_SAMPLE_CONSENT}
          </p>
        )}
      </Step>

      {/* 3단계: 지정인 본인 동의 */}
      <Step number={3} title="지정인 본인에게 동의받기" done={null}>
        {error ? (
          <ErrorText>
            지정인을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.
          </ErrorText>
        ) : guardians.length === 0 ? (
          <p className="text-gray-600">아직 넣은 지정인이 없어요.</p>
        ) : (
          <ul
            data-testid="guardian-list"
            className="flex flex-col divide-y divide-gray-200 rounded border border-gray-300"
          >
            {guardians.map((guardian) => {
              const notify = canNotify(elder, guardian);
              return (
                <li key={guardian.id} className="flex flex-col gap-2 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="font-medium">
                        {guardian.call_name} 님
                      </span>{" "}
                      · {relationLabel(guardian.relation)} ·{" "}
                      {maskPhone(guardian.phone)}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-sm ${
                        notify ? "" : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {notify
                        ? "알림 받음"
                        : !consented
                          ? "아직 알림 안 감 (1단계 견본 동의 필요)"
                          : "아직 알림 안 감 (본인 동의 전)"}
                    </span>
                  </div>
                  <GuardianConsent
                    guardianId={guardian.id}
                    consentDate={guardian.consent_date}
                  />
                  <GuardianDelete
                    guardianId={guardian.id}
                    name={guardian.call_name}
                    last={guardians.length === 1}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Step>
    </>
  );

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-bold">지정인</h2>
      <p className="text-sm text-gray-600">
        {folded
          ? GUARDIAN_NONE_NOTE
          : "지정인 없이도 할 수 있어요. 정하신다면 아래 순서대로 해 주세요."}
      </p>

      {folded ? (
        <details>
          <summary className="cursor-pointer list-none rounded border border-gray-400 px-3 py-2 active:bg-gray-200 [&::-webkit-details-marker]:hidden">
            {GUARDIAN_ADD_FOLD}
          </summary>
          <div className="mt-3 flex flex-col gap-3">{steps}</div>
        </details>
      ) : (
        steps
      )}
    </section>
  );
}

function Step({
  number,
  title,
  done,
  children,
}: {
  number: number;
  title: string;
  done: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded border border-gray-300 p-3">
      <h3 className="flex flex-wrap items-center gap-2 font-medium">
        <span className="rounded-full bg-black px-2 text-sm text-white">
          {number}단계
        </span>
        {title}
        {done && <span className="text-sm">✓ {done}</span>}
      </h3>
      {children}
    </div>
  );
}
