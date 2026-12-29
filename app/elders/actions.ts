"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readFormValues, requireUser, updateOwned } from "@/lib/action-helpers";
import {
  contactTimeKo,
  ELDER_ROWS,
  isElderRowKey,
  maskPhone,
  parseElderForm,
  parseRelation,
  type ElderFormValues,
  type ElderRowKey,
} from "@/lib/elders";
import {
  ELDER_NOT_VISIBLE,
  FAMILY_NAME_NEEDED,
  RELATION_NEEDED,
  RESUMED,
  ROW_SAVE_FAILED,
  rowSavedText,
  SENDER_STOPPED,
} from "@/lib/messages";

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
  if (!access.ok)
    return { status: "error", message: access.message, values: {} };

  const parsed = parseElderForm(formData, { phoneOptional: false });
  if (!parsed.ok) {
    return { status: "error", message: parsed.message, values: parsed.values };
  }

  const values = readFormValues(formData);
  const family = parseRelation(values.relation);
  if (family === null) return { status: "error", message: RELATION_NEEDED, values };
  // 가족이면 누가 같이 보는지 그분이 아셔야 한다 (D13·D35)
  if (family && !parsed.input.sender_label) {
    return { status: "error", message: FAMILY_NAME_NEEDED, values };
  }

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from("elders")
    .insert({
      ...parsed.input,
      family,
      family_title: family ? parsed.input.family_title : null,
      operator_id: access.user.id,
    })
    .select("id")
    .single();

  if (error) {
    return {
      status: "error",
      message: "등록하지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
      values,
    };
  }

  // 바로 그분 화면으로: 맨 위에 다음에 할 일 한 가지가 보인다 (D40)
  redirect(`/elders/${created.id}`);
}

export type RowSaveResult =
  | { status: "saved"; message: string; tellElder: boolean }
  | { status: "error"; message: string };

// 어르신 정보 한 줄만 고친다 (12/15 UX 검토: 바꾸려는 값 바로 옆 [고치기]).
// 지금 값에 이 줄만 덮어써서 등록 때와 같은 검사를 거친다.
export async function updateElderRow(
  elderId: string,
  row: unknown,
  formData: FormData,
): Promise<RowSaveResult> {
  if (!isElderRowKey(row)) return { status: "error", message: ROW_SAVE_FAILED };
  const access = await requireUser({
    value: elderId,
    badMessage: ELDER_NOT_VISIBLE,
  });
  if (!access.ok) return { status: "error", message: access.message };

  const supabase = await createClient();
  const { data: elder, error: readError } = await supabase
    .from("elders")
    .select(
      "call_name, sender_label, family, family_title, phone, contact_time, first_notice_days, notify_on_stop, age_band, lives_alone, vision_hearing",
    )
    .eq("id", elderId)
    .maybeSingle();
  if (readError) return { status: "error", message: ROW_SAVE_FAILED };
  if (!elder) return { status: "error", message: ELDER_NOT_VISIBLE };

  const values: Record<string, string> = {
    call_name: elder.call_name,
    sender_label: elder.sender_label ?? "",
    family_title: elder.family_title ?? "",
    phone: "",
    contact_time: String(elder.contact_time).slice(0, 5),
    first_notice_days: String(elder.first_notice_days),
    notify_on_stop: elder.notify_on_stop ? "yes" : "no",
    age_band: elder.age_band ?? "",
    lives_alone: elder.lives_alone ? "on" : "",
    vision_hearing: elder.vision_hearing ? "on" : "",
  };
  const { columns, label } = ELDER_ROWS[row];
  for (const column of columns)
    values[column] = String(formData.get(column) ?? "");

  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  // 전화번호 줄에서는 빈칸을 그냥 두지 않는다
  const parsed = parseElderForm(form, { phoneOptional: row !== "phone" });
  if (!parsed.ok) return { status: "error", message: parsed.message };

  if (elder.family && row === "sender_label" && !parsed.input.sender_label) {
    return { status: "error", message: FAMILY_NAME_NEEDED };
  }

  const input = parsed.input as Record<string, unknown>;
  const changes = Object.fromEntries(
    columns.map((column) => [column, input[column]]),
  );
  const { updated, error } = await updateOwned("elders", elderId, changes);
  if (!updated) {
    return {
      status: "error",
      message: error ? ROW_SAVE_FAILED : ELDER_NOT_VISIBLE,
    };
  }

  const shown: Record<ElderRowKey, string | null> = {
    call_name: parsed.input.call_name,
    phone: maskPhone(parsed.input.phone ?? ""),
    contact_time: contactTimeKo(parsed.input.contact_time),
    first_notice_days: parsed.input.first_notice_days === 14 ? "2주" : "1주",
    notify_on_stop: parsed.input.notify_on_stop ? "예" : "아니요",
    sender_label: parsed.input.sender_label ?? "",
    family_title: parsed.input.family_title ?? "",
    marks: null,
  };
  refresh();
  return {
    status: "saved",
    message: rowSavedText(label, shown[row]),
    tellElder: row === "call_name" || row === "sender_label",
  };
}

export type ResumeState =
  | { status: "idle" }
  | { status: "saved"; message: string }
  | { status: "error"; message: string };

// 쉬시거나 멈추신 어르신을 다시 '진행 중'으로 (S14). 다시 시작은 발신인만 한다 (decisions D12).
// 어르신이 말씀하셨을 때만 누른다.
export async function resumeElder(elderId: string): Promise<ResumeState> {
  const access = await requireUser({
    value: elderId,
    badMessage: ELDER_NOT_VISIBLE,
  });
  if (!access.ok) return { status: "error", message: access.message };

  const { updated, error } = await updateOwned("elders", elderId, {
    status: "active",
    paused_month: null,
    stopped_at: null,
    stopped_by: null,
  });
  if (!updated) {
    return {
      status: "error",
      message: error
        ? "다시 시작하지 못했어요. 잠시 뒤에 다시 시도해 주세요."
        : ELDER_NOT_VISIBLE,
    };
  }

  refresh();
  return { status: "saved", message: RESUMED };
}

// 발신인 [알림 멈추기] (D12 고침, 12/24). 어르신이 그만 받겠다고 하셨을 때만 (확인 창에서 묻는다).
// 누가 멈췄는지 남기고 기록도 DB 함수가 한꺼번에 한다 (내 어르신만).
export async function stopElder(elderId: string): Promise<ResumeState> {
  const access = await requireUser({
    value: elderId,
    badMessage: ELDER_NOT_VISIBLE,
  });
  if (!access.ok) return { status: "error", message: access.message };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sender_stop", {
    p_elder_id: elderId,
  });
  if (error || data !== "ok") {
    return {
      status: "error",
      message: error
        ? "멈추지 못했어요. 잠시 뒤에 다시 시도해 주세요."
        : ELDER_NOT_VISIBLE,
    };
  }

  refresh();
  return { status: "saved", message: SENDER_STOPPED };
}
