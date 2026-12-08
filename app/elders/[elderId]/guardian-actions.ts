"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { todayKst } from "@/lib/dates";
import {
  NEED_SAMPLE_CONSENT,
  parseConsentDate,
  parseGuardianForm,
  type GuardianFormValues,
} from "@/lib/guardians";

export type GuardianFormState =
  | { status: "idle" }
  | { status: "saved"; message: string }
  | { status: "error"; message: string; values: GuardianFormValues };

export type SimpleState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; message: string };

function formValues(formData: FormData): GuardianFormValues {
  const values: GuardianFormValues = {};
  formData.forEach((value, key) => {
    if (typeof value === "string") values[key] = value;
  });
  return values;
}

// 원인을 찾을 수 있게 오류 코드를 붙인다
function withCode(message: string, error: { code?: string; message?: string }) {
  return `${message} (오류 코드: ${error.code ?? "없음"})`;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 지정인을 넣는다. 한 어르신에 2명까지 (DB 권한 규칙도 막는다).
export async function createGuardian(
  elderId: string,
  _prev: GuardianFormState,
  formData: FormData,
): Promise<GuardianFormState> {
  // 서버 함수는 화면 밖에서도 불릴 수 있으니, 여기서도 로그인을 확인한다.
  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "다시 로그인해 주세요.", values: {} };
  }
  if (!UUID_PATTERN.test(elderId)) {
    return { status: "error", message: "볼 수 없는 어르신이에요.", values: {} };
  }

  const parsed = parseGuardianForm(formData);
  if (!parsed.ok) {
    return { status: "error", message: parsed.message, values: parsed.values };
  }

  const supabase = await createClient();

  // 어르신이 견본에 동의하셔야 지정인을 넣을 수 있다
  const { data: elder, error: elderError } = await supabase
    .from("elders")
    .select("sample_consent_date")
    .eq("id", elderId)
    .maybeSingle();
  if (elderError || !elder) {
    return {
      status: "error",
      message: elderError
        ? withCode("어르신 정보를 불러오지 못했어요.", elderError)
        : "볼 수 없는 어르신이에요.",
      values: formValues(formData),
    };
  }
  if (!elder.sample_consent_date) {
    return { status: "error", message: NEED_SAMPLE_CONSENT, values: formValues(formData) };
  }

  const { error } = await supabase
    .from("guardians")
    .insert({ ...parsed.input, elder_id: elderId, operator_id: user.id });

  if (error) {
    return {
      status: "error",
      // 권한 규칙에 막히면(2명이 넘음 등) 42501
      message:
        error.code === "42501"
          ? "지정인은 2명까지 넣을 수 있어요."
          : withCode("지정인을 넣지 못했어요. 잠시 뒤에 다시 시도해 주세요.", error),
      values: formValues(formData),
    };
  }

  refresh();
  return { status: "saved", message: `${parsed.input.call_name}님을 넣었어요.` };
}

// 지정인 본인이 동의한 날을 넣거나 지운다 (칸을 비우고 저장하면 지움).
export async function setGuardianConsent(
  guardianId: string,
  _prev: SimpleState,
  formData: FormData,
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "다시 로그인해 주세요." };
  if (!UUID_PATTERN.test(guardianId)) {
    return { status: "error", message: "볼 수 없는 지정인이에요." };
  }

  const consent = parseConsentDate(String(formData.get("consent_date") ?? ""));
  if (!consent.ok) {
    return { status: "error", message: "동의 날짜를 다시 골라 주세요." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("guardians")
    .update({ consent_date: consent.date })
    .eq("id", guardianId)
    .select("id");

  if (error || !data || data.length === 0) {
    return {
      status: "error",
      message: error
        ? withCode("저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요.", error)
        : "저장하지 못했어요. 이 지정인을 바꿀 수 없어요.",
    };
  }

  refresh();
  return { status: "saved" };
}

// 견본 설정: '항목 이름 빼기'를 바꾸거나, 어르신이 견본에 동의하신 날을 남긴다.
// 동의를 받은 뒤 견본 내용(항목 이름 빼기)이 바뀌면 동의를 지워 다시 받게 한다 (지킬 것 1).
export async function saveSampleConsent(
  elderId: string,
  _prev: SimpleState,
  formData: FormData,
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "다시 로그인해 주세요." };
  if (!UUID_PATTERN.test(elderId)) {
    return { status: "error", message: "볼 수 없는 어르신이에요." };
  }

  const hideItemName = formData.get("hide_item_name") === "on";
  const intent = String(formData.get("intent") ?? "");

  const supabase = await createClient();
  const { data: elder, error: readError } = await supabase
    .from("elders")
    .select("hide_item_name, sample_consent_date")
    .eq("id", elderId)
    .maybeSingle();

  if (readError || !elder) {
    return { status: "error", message: "볼 수 없는 어르신이에요." };
  }

  const changes: { hide_item_name: boolean; sample_consent_date?: string | null } = {
    hide_item_name: hideItemName,
  };
  if (intent === "consent") {
    // 실제 항목으로 만든 견본에 동의를 받아야 한다 (예시 견본에는 동의 못 받음)
    const { count } = await supabase
      .from("items")
      .select("id", { count: "exact", head: true })
      .eq("elder_id", elderId)
      .eq("active", true);
    if (!count) {
      return {
        status: "error",
        message: "항목을 먼저 넣어 주세요. 실제 항목으로 만든 견본에 동의를 받아야 해요.",
      };
    }
    changes.sample_consent_date = todayKst();
  } else if (hideItemName !== elder.hide_item_name) {
    changes.sample_consent_date = null;
  }

  const { data, error } = await supabase
    .from("elders")
    .update(changes)
    .eq("id", elderId)
    .select("id");

  if (error || !data || data.length === 0) {
    return {
      status: "error",
      message: error
        ? withCode("저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요.", error)
        : "저장하지 못했어요. 이 어르신을 바꿀 수 없어요.",
    };
  }

  refresh();
  return { status: "saved" };
}
