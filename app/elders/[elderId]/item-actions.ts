"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { readFormValues, requireUser, updateOwned, withCode } from "@/lib/action-helpers";
import { parseItemForm, type ItemFormValues } from "@/lib/items";
import {
  ELDER_NOT_VISIBLE,
  josa,
} from "@/lib/messages";

export type ItemFormState =
  | { status: "idle" }
  | { status: "saved"; message: string }
  | { status: "error"; message: string; values: ItemFormValues }
  // 같은 이름 항목이 이미 있을 때: 한 번 묻고, 그래도 넣으면 저장한다 (12/11 사용자 요청)
  | { status: "confirm"; message: string; values: ItemFormValues };

// 다시 채울 값에서 '한 번 더 넣기' 표시는 뺀다 (다음 저장 때 다시 묻도록)
const formValues = (formData: FormData) => readFormValues(formData, ["confirm_duplicate"]);

// 어르신에게 꼬박꼬박 나가는 돈 항목을 하나 넣는다.
export async function createItem(
  elderId: string,
  _prev: ItemFormState,
  formData: FormData,
): Promise<ItemFormState> {
  const access = await requireUser({ value: elderId, badMessage: ELDER_NOT_VISIBLE });
  if (!access.ok) return { status: "error", message: access.message, values: {} };

  const parsed = parseItemForm(formData);
  if (!parsed.ok) {
    return { status: "error", message: parsed.message, values: parsed.values };
  }

  const supabase = await createClient();

  // 같은 어르신에게 이름이 같은 항목이 있으면 먼저 한 번 묻는다. 막지는 않는다.
  // 진짜로 둘인 경우(보험 두 개, 집 두 곳 관리비)가 있어서다. 꺼 둔 항목도 같이 알려 준다.
  if (formData.get("confirm_duplicate") !== "1") {
    const { data: same } = await supabase
      .from("items")
      .select("institution, active")
      .eq("elder_id", elderId)
      .eq("name", parsed.input.name);
    if (same && same.length > 0) {
      const name = parsed.input.name;
      const identical = same.some((i) => i.institution === parsed.input.institution);
      const message = identical
        ? `${name}(${parsed.input.institution})${josa(parsed.input.institution, "이", "가")} 이미 똑같이 있어요. 한 번 더 넣을까요?`
        : `${name}${josa(name, "이", "가")} 이미 있어요(${same
            .map((i) => (i.active ? i.institution : `${i.institution}, 꺼짐`))
            .join(" / ")}). 다른 ${name}${josa(name, "이", "가")} 맞나요?`;
      return { status: "confirm", message, values: formValues(formData) };
    }
  }

  // 내 어르신이 아니면 DB 권한(RLS)이 넣기를 막는다.
  const { error } = await supabase
    .from("items")
    .insert({ ...parsed.input, elder_id: elderId, operator_id: access.user.id });

  if (error) {
    return {
      status: "error",
      message: "항목을 넣지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
      values: formValues(formData),
    };
  }

  refresh();
  return { status: "saved", message: `${parsed.input.name}${josa(parsed.input.name, "을", "를")} 넣었어요.` };
}

export type ToggleState = { status: "idle" } | { status: "error"; message: string };

// 항목을 켜거나 끈다. 지우지는 않는다.
export async function setItemActive(
  itemId: string,
  active: boolean,
): Promise<ToggleState> {
  const access = await requireUser({ value: itemId, badMessage: "볼 수 없는 항목이에요." });
  if (!access.ok) return { status: "error", message: access.message };

  const { updated, error } = await updateOwned("items", itemId, { active });
  if (!updated) {
    return {
      status: "error",
      message: error
        ? withCode("바꾸지 못했어요. 잠시 뒤에 다시 시도해 주세요.", error)
        : "바꾸지 못했어요. 이 항목을 바꿀 수 없어요.",
    };
  }

  refresh();
  return { status: "idle" };
}
