"use server";

import { SAVE_FAILED } from "@/lib/messages";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid, requireUser, withCode } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/form";
import { linkOccurrences, saveOccurrences, type AskItemRef } from "@/lib/ask-messages";
import { isValidDate } from "@/lib/schedule";
import { ASK_KINDS } from "@/lib/outgoing";

export type EditState = ActionState;

const TIME_PATTERN = /^\d{2}:\d{2}$/;

// 미리 본 '다음 날 묻는 문자'의 문안을 고쳐 저장한다.
// 이때 처음으로 회차와 문자가 저장된다 (미리 보기만 할 때는 저장하지 않음, decisions D8).
export async function saveMessageEdit(
  _prev: EditState,
  formData: FormData,
): Promise<EditState> {
  const access = await requireUser();
  if (!access.ok) return { status: "error", message: access.message };
  const user = access.user;

  const elderId = String(formData.get("elder_id") ?? "");
  const sendDate = String(formData.get("send_date") ?? "");
  const sendTime = String(formData.get("send_time") ?? "");
  const greetingLineId = String(formData.get("greeting_line_id") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  const rawKind = String(formData.get("kind") ?? "");
  const kind = (ASK_KINDS as readonly string[]).includes(rawKind) ? rawKind : "ask_d1";

  let items: AskItemRef[] = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    items = [];
  }

  if (
    !isUuid(elderId) ||
    !isValidDate(sendDate) ||
    !TIME_PATTERN.test(sendTime) ||
    items.length === 0 ||
    items.some(
      (i) =>
        !isUuid(i.itemId) || !isValidDate(i.dueDate) || !isValidDate(i.d0),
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
  const { data: occurrences, error: occError } = await saveOccurrences(
    supabase,
    user.id,
    elderId,
    items,
  );
  if (occError || !occurrences) {
    return { status: "error", message: withCode(SAVE_FAILED, occError) };
  }

  // 2) 문자: 같은 어르신·같은 날 '다음 날 묻기'가 이미 있으면 고치고, 없으면 만든다
  const { data: existing, error: findError } = await supabase
    .from("messages")
    .select("id, status")
    .eq("elder_id", elderId)
    .eq("send_date", sendDate)
    .in("kind", ASK_KINDS)
    .is("guardian_id", null)
    .maybeSingle();
  if (findError) {
    return { status: "error", message: withCode(SAVE_FAILED, findError) };
  }
  if (existing && existing.status !== "preview") {
    return { status: "error", message: "이미 예약했거나 보낸 문자라 고칠 수 없어요." };
  }

  let messageId: string;
  if (existing) {
    messageId = existing.id as string;
    const { error } = await supabase
      .from("messages")
      .update({ body, edited: true })
      .eq("id", messageId);
    if (error) return { status: "error", message: withCode(SAVE_FAILED, error) };
  } else {
    const { data, error } = await supabase
      .from("messages")
      .insert({
        operator_id: user.id,
        elder_id: elderId,
        kind,
        send_date: sendDate,
        send_time: sendTime,
        body,
        status: "preview",
        edited: true,
        greeting_line_id: isUuid(greetingLineId) ? greetingLineId : null,
      })
      .select("id")
      .single();
    if (error || !data) {
      return { status: "error", message: withCode(SAVE_FAILED, error) };
    }
    messageId = data.id as string;
  }

  // 3) 문자에 묶인 회차
  const { error: linkError } = await linkOccurrences(supabase, user.id, messageId, occurrences);
  if (linkError) {
    return { status: "error", message: withCode(SAVE_FAILED, linkError) };
  }

  refresh();
  return { status: "saved" };
}

// 고친 문안을 지우고 처음 문안(자동으로 만든 문안)으로 되돌린다. 미리 보기 문자만.
export async function revertMessageEdit(messageId: string): Promise<EditState> {
  const access = await requireUser({ value: messageId, badMessage: "되돌릴 수 없는 문자예요." });
  if (!access.ok) return { status: "error", message: access.message };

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
