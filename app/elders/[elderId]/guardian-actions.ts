"use server";

import { ELDER_NOT_VISIBLE } from "@/lib/messages";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { readFormValues, requireUser, updateOwned, withCode } from "@/lib/action-helpers";
import { todayKst } from "@/lib/dates";
import {
  NEED_SAMPLE_CONSENT,
  parseConsentDate,
  parseGuardianForm,
  type GuardianFormValues,
} from "@/lib/guardians";

import type { ActionState } from "@/lib/form";
export type GuardianFormState =
  | { status: "idle" }
  | { status: "saved"; message: string }
  | { status: "error"; message: string; values: GuardianFormValues };

export type SimpleState = ActionState;

// 지정인을 넣는다. 한 어르신에 2명까지 (DB 권한 규칙도 막는다).
export async function createGuardian(
  elderId: string,
  _prev: GuardianFormState,
  formData: FormData,
): Promise<GuardianFormState> {
  const access = await requireUser({ value: elderId, badMessage: ELDER_NOT_VISIBLE });
  if (!access.ok) return { status: "error", message: access.message, values: {} };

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
        : ELDER_NOT_VISIBLE,
      values: readFormValues(formData),
    };
  }
  if (!elder.sample_consent_date) {
    return { status: "error", message: NEED_SAMPLE_CONSENT, values: readFormValues(formData) };
  }

  const { error } = await supabase
    .from("guardians")
    .insert({ ...parsed.input, elder_id: elderId, operator_id: access.user.id });

  if (error) {
    return {
      status: "error",
      // 권한 규칙에 막히면(2명이 넘음 등) 42501
      message:
        error.code === "42501"
          ? "지정인은 2명까지 넣을 수 있어요."
          : withCode("지정인을 넣지 못했어요. 잠시 뒤에 다시 시도해 주세요.", error),
      values: readFormValues(formData),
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
  const access = await requireUser({ value: guardianId, badMessage: "볼 수 없는 지정인이에요." });
  if (!access.ok) return { status: "error", message: access.message };

  const consent = parseConsentDate(String(formData.get("consent_date") ?? ""));
  if (!consent.ok) {
    return { status: "error", message: "동의 날짜를 다시 골라 주세요." };
  }

  const { updated, error } = await updateOwned("guardians", guardianId, {
    consent_date: consent.date,
  });
  if (!updated) {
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
  const access = await requireUser({ value: elderId, badMessage: ELDER_NOT_VISIBLE });
  if (!access.ok) return { status: "error", message: access.message };

  const hideItemName = formData.get("hide_item_name") === "on";
  const intent = String(formData.get("intent") ?? "");

  const supabase = await createClient();
  const { data: elder, error: readError } = await supabase
    .from("elders")
    .select("hide_item_name, sample_consent_date")
    .eq("id", elderId)
    .maybeSingle();

  if (readError || !elder) {
    return { status: "error", message: ELDER_NOT_VISIBLE };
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

  const { updated, error } = await updateOwned("elders", elderId, changes);
  if (!updated) {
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

// 지정인 한 명을 뺀다 (12/23 보안 검토). 제3자라 동의를 거두면 번호를 지운다.
// 그 지정인에게 보낸 문자 기록도 같이 지워진다 (DB가 이어서 지움).
export async function deleteGuardian(guardianId: string): Promise<SimpleState> {
  const access = await requireUser({ value: guardianId, badMessage: "볼 수 없는 지정인이에요." });
  if (!access.ok) return { status: "error", message: access.message };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("guardians")
    .delete()
    .eq("id", guardianId)
    .select("id");
  if (error) {
    return { status: "error", message: withCode("빼지 못했어요. 잠시 뒤에 다시 시도해 주세요.", error) };
  }
  if (!data || data.length === 0) {
    return { status: "error", message: "이미 빠졌거나 볼 수 없는 지정인이에요." };
  }

  refresh();
  return { status: "saved" };
}
