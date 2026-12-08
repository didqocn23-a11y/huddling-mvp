"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { parseElderForm, type ElderFormValues } from "@/lib/elders";

export type ElderFormState =
  | { status: "idle" }
  | { status: "saved"; message: string }
  | { status: "error"; message: string; values: ElderFormValues };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formValues(formData: FormData): ElderFormValues {
  const values: ElderFormValues = {};
  formData.forEach((value, key) => {
    if (typeof value === "string") values[key] = value;
  });
  return values;
}

// 어르신을 새로 등록한다. 상태는 '진행 중'으로 시작한다(DB 기본값).
export async function createElder(
  _prev: ElderFormState,
  formData: FormData,
): Promise<ElderFormState> {
  // 서버 함수는 화면 밖에서도 불릴 수 있으니, 여기서도 로그인을 확인한다.
  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "다시 로그인해 주세요.", values: {} };
  }

  const parsed = parseElderForm(formData, { phoneOptional: false });
  if (!parsed.ok) {
    return { status: "error", message: parsed.message, values: parsed.values };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("elders")
    .insert({ ...parsed.input, operator_id: user.id });

  if (error) {
    return {
      status: "error",
      message: "등록하지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
      values: formValues(formData),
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
  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "다시 로그인해 주세요.", values: {} };
  }
  if (!UUID_PATTERN.test(elderId)) {
    return { status: "error", message: "볼 수 없는 어르신이에요.", values: {} };
  }

  const parsed = parseElderForm(formData, { phoneOptional: true });
  if (!parsed.ok) {
    return { status: "error", message: parsed.message, values: parsed.values };
  }

  const { phone, ...rest } = parsed.input;
  const changes = phone ? { ...rest, phone } : rest;

  // 내 어르신이 아니면 DB 권한(RLS) 때문에 바뀌는 줄이 없다.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("elders")
    .update(changes)
    .eq("id", elderId)
    .select("id");

  if (error || !data || data.length === 0) {
    return {
      status: "error",
      message: error
        ? "고치지 못했어요. 잠시 뒤에 다시 시도해 주세요."
        : "볼 수 없는 어르신이에요.",
      values: formValues(formData),
    };
  }

  refresh();
  return { status: "saved", message: "고친 내용을 저장했어요." };
}
