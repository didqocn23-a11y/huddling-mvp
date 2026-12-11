"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { parseItemForm, type ItemFormValues } from "@/lib/items";
import { josa } from "@/lib/messages";

export type ItemFormState =
  | { status: "idle" }
  | { status: "saved"; message: string }
  | { status: "error"; message: string; values: ItemFormValues }
  // 같은 이름 항목이 이미 있을 때: 한 번 묻고, 그래도 넣으면 저장한다 (12/11 사용자 요청)
  | { status: "confirm"; message: string; values: ItemFormValues };

function formValues(formData: FormData) {
  const values: ItemFormValues = {};
  formData.forEach((value, key) => {
    if (typeof value === "string" && key !== "confirm_duplicate") values[key] = value;
  });
  return values;
}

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
    .insert({ ...parsed.input, elder_id: elderId, operator_id: user.id });

  if (error) {
    return {
      status: "error",
      message: "항목을 넣지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
      values: formValues(formData),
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
