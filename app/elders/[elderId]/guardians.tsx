import { createClient } from "@/lib/supabase/server";
import { formatKoreanDate, nextDueDate } from "@/lib/dates";
import { maskPhone } from "@/lib/elders";
import {
  canNotify,
  MAX_GUARDIANS,
  NEED_SAMPLE_CONSENT,
  relationLabel,
} from "@/lib/guardians";
import { createGuardian } from "./guardian-actions";
import { GuardianConsent } from "./guardian-consent";
import { GuardianForm } from "./guardian-form";
import { SampleConsent } from "./sample-consent";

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
    ? { d0: nextDueDate(item), institution: item.institution, itemName: item.name }
    : { d0: "2027-01-15", institution: "농협", itemName: "관리비" };

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-bold">지정인</h2>

      {error ? (
        <p role="alert" className="text-red-700">
          지정인을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.
        </p>
      ) : guardians.length === 0 ? (
        <p className="rounded border border-dashed border-gray-400 p-4 text-gray-600">
          지정인 없이도 할 수 있어요
        </p>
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
                    <span className="font-medium">{guardian.call_name}님</span> ·{" "}
                    {relationLabel(guardian.relation)} · {maskPhone(guardian.phone)}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-sm ${
                      notify
                        ? "bg-green-100 text-green-900"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {notify ? "알림 받음" : "아직 알림 안 감 (동의 전)"}
                  </span>
                </div>
                <p className="text-sm text-gray-600">
                  본인 동의:{" "}
                  {guardian.consent_date
                    ? formatKoreanDate(guardian.consent_date)
                    : "아직"}{" "}
                  · 어르신 견본 동의:{" "}
                  {elder.sample_consent_date
                    ? formatKoreanDate(elder.sample_consent_date)
                    : "아직"}
                </p>
                <GuardianConsent
                  guardianId={guardian.id}
                  consentDate={guardian.consent_date}
                />
              </li>
            );
          })}
        </ul>
      )}

      <SampleConsent
        elderId={elder.id}
        elderName={elder.call_name}
        days={elder.first_notice_days}
        payment={payment}
        isExample={!item}
        hideItemName={elder.hide_item_name}
        sampleConsentDate={elder.sample_consent_date}
      />

      {!error &&
        guardians.length < MAX_GUARDIANS &&
        (elder.sample_consent_date ? (
          <GuardianForm action={createGuardian.bind(null, elder.id)} />
        ) : (
          <p
            data-testid="need-sample-consent"
            className="rounded border border-orange-400 bg-orange-50 p-3 text-orange-900"
          >
            {NEED_SAMPLE_CONSENT}
          </p>
        ))}
    </section>
  );
}
