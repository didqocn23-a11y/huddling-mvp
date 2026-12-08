"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { parseItemForm, type ItemFormValues } from "@/lib/items";

export type ItemFormState =
  | { status: "idle" }
  | { status: "saved"; message: string }
  | { status: "error"; message: string; values: ItemFormValues };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 어르신에게 꼬박꼬박 나가는 돈 항목을 하나 넣는다.
export async function createItem(
  elderId: string,
  _prev: ItemFormState,
  formData: FormData,
): Promise<ItemFormState> {
  // 서버 함수는 화면 밖에서도 불릴 수 있으니, 여기서도 로그인을 확인한다.
  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "다시 로그인해 주세요.", values: {} };
  }
  if (!UUID_PATTERN.test(elderId)) {
    return { status: "error", message: "볼 수 없는 어르신이에요.", values: {} };
  }

  const parsed = parseItemForm(formData);
  if (!parsed.ok) {
    return { status: "error", message: parsed.message, values: parsed.values };
  }

  // 내 어르신이 아니면 DB 권한(RLS)이 넣기를 막는다.
  const supabase = await createClient();
  const { error } = await supabase
    .from("items")
    .insert({ ...parsed.input, elder_id: elderId, operator_id: user.id });

  if (error) {
    const values: ItemFormValues = {};
    formData.forEach((value, key) => {
      if (typeof value === "string") values[key] = value;
    });
    return {
      status: "error",
      message: "항목을 넣지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
      values,
    };
  }

  refresh();
  return { status: "saved", message: `${parsed.input.name}을(를) 넣었어요.` };
}

export type ToggleState = { status: "idle" } | { status: "error"; message: string };

// 항목을 켜거나 끈다. 지우지는 않는다.
export async function setItemActive(
  itemId: string,
  active: boolean,
): Promise<ToggleState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "다시 로그인해 주세요." };
  if (!UUID_PATTERN.test(itemId)) {
    return { status: "error", message: "볼 수 없는 항목이에요." };
  }

  // 내 항목이 아니면 DB 권한(RLS) 때문에 바뀌는 줄이 없다.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("items")
    .update({ active })
    .eq("id", itemId)
    .select("id");

  if (error || !data || data.length === 0) {
    return {
      status: "error",
      message: error
        ? `바꾸지 못했어요. 잠시 뒤에 다시 시도해 주세요. (${error.code ?? "오류"})`
        : "바꾸지 못했어요. 이 항목을 바꿀 수 없어요.",
    };
  }

  refresh();
  return { status: "idle" };
}
