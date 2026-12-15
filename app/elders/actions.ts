"use server";

import { redirect } from "next/navigation";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { readFormValues, requireUser, updateOwned } from "@/lib/action-helpers";
import { parseElderForm, type ElderFormValues } from "@/lib/elders";
import { ELDER_NOT_VISIBLE, RESUMED } from "@/lib/messages";

export type ElderFormState =
  | { status: "idle" }
  | { status: "saved"; message: string }
  | { status: "error"; message: string; values: ElderFormValues };

// 어르신을 새로 등록한다. 상태는 '진행 중'으로 시작한다(DB 기본값).
export async function createElder(
  _prev: ElderFormState,
  formData: FormData,
): Promise<ElderFormState> {
  const access = await requireUser();
  if (!access.ok) return { status: "error", message: access.message, values: {} };

  const parsed = parseElderForm(formData, { phoneOptional: false });
  if (!parsed.ok) {
    return { status: "error", message: parsed.message, values: parsed.values };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("elders")
    .insert({ ...parsed.input, operator_id: access.user.id });

  if (error) {
    return {
      status: "error",
      message: "등록하지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
      values: readFormValues(formData),
    };
  }

  // 목록에 새 어르신이 바로 보이도록 지금 화면을 새로 그린다.
  refresh();
  return { status: "saved", message: `${parsed.input.call_name}님을 등록했어요.` };
}

// 등록한 내용을 고친다. 전화번호 칸이 비어 있으면 전화번호는 그대로 둔다.
export async function updateElder(
  elderId: string,
  _prev: ElderFormState,
  formData: FormData,
): Promise<ElderFormState> {
  const access = await requireUser({ value: elderId, badMessage: ELDER_NOT_VISIBLE });
  if (!access.ok) return { status: "error", message: access.message, values: {} };

  const parsed = parseElderForm(formData, { phoneOptional: true });
  if (!parsed.ok) {
    return { status: "error", message: parsed.message, values: parsed.values };
  }

  const { phone, ...rest } = parsed.input;
  const changes = phone ? { ...rest, phone } : rest;

  const { updated, error } = await updateOwned("elders", elderId, changes);
  if (!updated) {
    return {
      status: "error",
      message: error ? "고치지 못했어요. 잠시 뒤에 다시 시도해 주세요." : ELDER_NOT_VISIBLE,
      values: readFormValues(formData),
    };
  }

  // 저장하면 고치기 칸을 닫고 요약으로 돌아간다 (이름 옆 '고치기', 12/15)
  redirect(`/elders/${elderId}?saved=1`);
}

export type ResumeState =
  | { status: "idle" }
  | { status: "saved"; message: string }
  | { status: "error"; message: string };

// 쉬시거나 멈추신 어르신을 다시 '진행 중'으로 (S14). 다시 시작은 발신인만 한다 (decisions D12).
// 어르신이 말씀하셨을 때만 누른다.
export async function resumeElder(elderId: string): Promise<ResumeState> {
  const access = await requireUser({ value: elderId, badMessage: ELDER_NOT_VISIBLE });
  if (!access.ok) return { status: "error", message: access.message };

  const { updated, error } = await updateOwned("elders", elderId, {
    status: "active",
    paused_month: null,
    stopped_at: null,
  });
  if (!updated) {
    return {
      status: "error",
      message: error ? "다시 시작하지 못했어요. 잠시 뒤에 다시 시도해 주세요." : ELDER_NOT_VISIBLE,
    };
  }

  refresh();
  return { status: "saved", message: RESUMED };
}
