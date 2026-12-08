"use server";

import { refresh } from "next/cache";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { isValidDate } from "@/lib/schedule";

export type EditState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; message: string };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME_PATTERN = /^\d{2}:\d{2}$/;

type BundledItem = { itemId: string; dueDate: string; d0: string };

function withCode(message: string, error: { code?: string }) {
  return `${message} (오류 코드: ${error.code ?? "없음"})`;
}

// 미리 본 '다음 날 묻는 문자'의 문안을 고쳐 저장한다.
// 이때 처음으로 회차와 문자가 저장된다 (미리 보기만 할 때는 저장하지 않음, decisions D8).
export async function saveMessageEdit(
  _prev: EditState,
  formData: FormData,
): Promise<EditState> {
  // 서버 함수는 화면 밖에서도 불릴 수 있으니, 여기서도 로그인을 확인한다.
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "다시 로그인해 주세요." };

  const elderId = String(formData.get("elder_id") ?? "");
  const sendDate = String(formData.get("send_date") ?? "");
  const sendTime = String(formData.get("send_time") ?? "");
  const greetingLineId = String(formData.get("greeting_line_id") ?? "");
  const body = String(formData.get("body") ?? "").trim();

  let items: BundledItem[] = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    items = [];
  }

  if (
    !UUID_PATTERN.test(elderId) ||
    !isValidDate(sendDate) ||
    !TIME_PATTERN.test(sendTime) ||
    items.length === 0 ||
    items.some(
      (i) =>
        !UUID_PATTERN.test(i.itemId) || !isValidDate(i.dueDate) || !isValidDate(i.d0),
    )
  ) {
    return { status: "error", message: "문자 정보가 맞지 않아요. 새로고침해 주세요." };
  }
  if (body.length === 0) {
    return { status: "error", message: "문안을 비울 수 없어요." };
  }
  if (body.length > 1000) {
    return { status: "error", message: "문안은 1000자까지 쓸 수 있어요." };
  }

  const supabase = await createClient();

  // 1) 회차 (내 항목이 아니면 DB 권한 규칙이 막는다)
  const { data: occurrences, error: occError } = await supabase
    .from("occurrences")
    .upsert(
      items.map((i) => ({
        operator_id: user.id,
        elder_id: elderId,
        item_id: i.itemId,
        due_date: i.dueDate,
        d0: i.d0,
      })),
      { onConflict: "item_id,due_date" },
    )
    .select("id");
  if (occError || !occurrences) {
    return { status: "error", message: withCode("저장하지 못했어요.", occError ?? {}) };
  }

  // 2) 문자: 같은 어르신·같은 날 '다음 날 묻기'가 이미 있으면 고치고, 없으면 만든다
  const { data: existing, error: findError } = await supabase
    .from("messages")
    .select("id, status")
    .eq("elder_id", elderId)
    .eq("send_date", sendDate)
    .eq("kind", "ask_d1")
    .is("guardian_id", null)
    .maybeSingle();
  if (findError) {
    return { status: "error", message: withCode("저장하지 못했어요.", findError) };
  }
  if (existing && existing.status !== "preview") {
    return { status: "error", message: "이미 예약했거나 보낸 문자라 고칠 수 없어요." };
  }

  let messageId = existing?.id as string | undefined;
  if (messageId) {
    const { error } = await supabase
      .from("messages")
      .update({ body, edited: true })
      .eq("id", messageId);
    if (error) return { status: "error", message: withCode("저장하지 못했어요.", error) };
  } else {
    const { data, error } = await supabase
      .from("messages")
      .insert({
        operator_id: user.id,
        elder_id: elderId,
        kind: "ask_d1",
        send_date: sendDate,
        send_time: sendTime,
        body,
        status: "preview",
        edited: true,
        greeting_line_id: UUID_PATTERN.test(greetingLineId) ? greetingLineId : null,
      })
      .select("id")
      .single();
    if (error || !data) {
      return { status: "error", message: withCode("저장하지 못했어요.", error ?? {}) };
    }
    messageId = data.id;
  }

  // 3) 문자에 묶인 회차
  const { error: linkError } = await supabase.from("message_occurrences").upsert(
    occurrences.map((o) => ({
      message_id: messageId,
      occurrence_id: o.id,
      operator_id: user.id,
    })),
    { onConflict: "message_id,occurrence_id", ignoreDuplicates: true },
  );
  if (linkError) {
    return { status: "error", message: withCode("저장하지 못했어요.", linkError) };
  }

  refresh();
  return { status: "saved" };
}

// 고친 문안을 지우고 처음 문안(자동으로 만든 문안)으로 되돌린다. 미리 보기 문자만.
export async function revertMessageEdit(messageId: string): Promise<EditState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "다시 로그인해 주세요." };
  if (!UUID_PATTERN.test(messageId)) {
    return { status: "error", message: "되돌릴 수 없는 문자예요." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .delete()
    .eq("id", messageId)
    .eq("status", "preview")
    .select("id");
  if (error || !data || data.length === 0) {
    return {
      status: "error",
      message: error ? withCode("되돌리지 못했어요.", error) : "되돌릴 수 없는 문자예요.",
    };
  }

  refresh();
  return { status: "saved" };
}
