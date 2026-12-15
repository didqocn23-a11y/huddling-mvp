"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid, requireUser, updateOwned, withCode } from "@/lib/action-helpers";
import { one, type ActionState } from "@/lib/form";
import { SAVE_FAILED, findForbidden, guardianHelpText, guardianUnpaidNotice } from "@/lib/messages";
import { GUARDIAN_UNPAID_KIND, guardianNoticeDue } from "@/lib/guardian-notice";
import { nowTimeKst, todayKst } from "@/lib/dates";

export type HelpActionState = ActionState;

const NOT_FOUND = "이 도움 요청을 찾을 수 없어요. 새로고침해 주세요.";

// 발신인이 '확인함'을 누른다 (S15). 빨간 칸이 사라진다.
export async function markHelpHandled(helpRequestId: string): Promise<HelpActionState> {
  const access = await requireUser({ value: helpRequestId, badMessage: NOT_FOUND });
  if (!access.ok) return { status: "error", message: access.message };

  const { updated, error } = await updateOwned(
    "help_requests",
    helpRequestId,
    { handled_at: new Date().toISOString() },
    "handled_at",
  );
  if (!updated) {
    return {
      status: "error",
      message: error ? withCode(SAVE_FAILED, error) : NOT_FOUND,
    };
  }
  refresh();
  return { status: "saved" };
}

// 발신인이 자기 휴대폰으로 지정인에게 문자를 보낸 뒤 '보냄'을 누른다 (S15, D22).
// 앱은 문자를 보내지 않는다. 보냈다는 기록만 남기고, 어르신 화면에 "△△님께 연락드렸어요"가 보인다.
// 문안은 화면에서 받지 않고 여기서 다시 만든다 (금지어 검사, 지킬 것 2).
export async function markGuardianSent(
  helpRequestId: string,
  guardianId: string,
): Promise<HelpActionState> {
  const access = await requireUser({ value: helpRequestId, badMessage: NOT_FOUND });
  if (!access.ok) return { status: "error", message: access.message };
  if (!isUuid(guardianId)) return { status: "error", message: NOT_FOUND };

  const supabase = await createClient();
  // 내 도움 요청과 그 어르신 (DB 권한(RLS)이 내 것만 보여 준다)
  const { data: help } = await supabase
    .from("help_requests")
    .select("id, elder_id, elders(call_name)")
    .eq("id", helpRequestId)
    .maybeSingle();
  if (!help) return { status: "error", message: NOT_FOUND };

  // 그 어르신의, 본인이 동의한 지정인만 (S4)
  const { data: guardian } = await supabase
    .from("guardians")
    .select("id")
    .eq("id", guardianId)
    .eq("elder_id", help.elder_id)
    .not("consent_date", "is", null)
    .maybeSingle();
  if (!guardian) return { status: "error", message: "동의한 지정인이 아니에요." };

  // 이미 '보냄'을 눌렀으면 다시 남기지 않는다
  const { data: already } = await supabase
    .from("messages")
    .select("id")
    .eq("help_request_id", helpRequestId)
    .eq("guardian_id", guardianId)
    .limit(1);
  if (already && already.length > 0) {
    refresh();
    return { status: "saved" };
  }

  const elder = one(help.elders) as { call_name: string } | null;
  const body = guardianHelpText(elder?.call_name ?? "");
  if (findForbidden(body).length > 0) {
    return { status: "error", message: "문안에 쓰면 안 되는 말이 있어요." };
  }

  const { error } = await supabase.from("messages").insert({
    operator_id: access.user.id,
    elder_id: help.elder_id,
    guardian_id: guardianId,
    help_request_id: helpRequestId,
    kind: "help_guardian",
    send_date: todayKst(),
    send_time: nowTimeKst(),
    body,
    status: "sent",
    channel: "sender_phone",
    sent_at: new Date().toISOString(),
  });
  if (error) {
    return { status: "error", message: withCode(SAVE_FAILED, error) };
  }
  refresh();
  return { status: "saved" };
}

const OCC_NOT_FOUND = "이 회차를 찾을 수 없어요. 새로고침해 주세요.";

// 미납 7일째: 발신인이 자기 휴대폰으로 지정인에게 문자를 보낸 뒤 '보냄'을 누른다 (S17, D22).
// 기록은 messages(guardian_unpaid) + message_occurrences(어느 회차 일인지).
// 어르신 화면에 7일 동안 "정해 두신 대로 △△님께 12월 10일 관리비 일로 연락드렸어요."가 보인다.
// 조건(7일째·진행 중·견본 동의·지정인 본인 동의)과 문안은 화면에서 받지 않고 여기서 다시 본다.
export async function markUnpaidGuardianSent(
  occurrenceId: string,
  guardianId: string,
): Promise<HelpActionState> {
  const access = await requireUser({ value: occurrenceId, badMessage: OCC_NOT_FOUND });
  if (!access.ok) return { status: "error", message: access.message };
  if (!isUuid(guardianId)) return { status: "error", message: OCC_NOT_FOUND };

  const supabase = await createClient();
  const { data: occ } = await supabase
    .from("occurrences")
    .select(
      "id, elder_id, d0, state, items(name, institution), elders(call_name, status, paused_month, first_notice_days, sample_consent_date, hide_item_name)",
    )
    .eq("id", occurrenceId)
    .maybeSingle();
  if (!occ) return { status: "error", message: OCC_NOT_FOUND };
  const elder = one(occ.elders) as {
    call_name: string;
    status: string;
    paused_month: string | null;
    first_notice_days: number;
    sample_consent_date: string | null;
    hide_item_name: boolean;
  } | null;
  const item = one(occ.items) as { name: string; institution: string } | null;
  if (!elder || !item) return { status: "error", message: OCC_NOT_FOUND };

  const today = todayKst();
  const { due, days } = guardianNoticeDue(occ, elder, today);
  if (!due || !elder.sample_consent_date) {
    return {
      status: "error",
      message: "지금은 지정인 문자를 보낼 때가 아니에요. 새로고침해 주세요.",
    };
  }

  const { data: guardian } = await supabase
    .from("guardians")
    .select("id")
    .eq("id", guardianId)
    .eq("elder_id", occ.elder_id)
    .not("consent_date", "is", null)
    .maybeSingle();
  if (!guardian) return { status: "error", message: "동의한 지정인이 아니에요." };

  // 이미 '보냄'을 눌렀으면 다시 남기지 않는다
  const { data: already } = await supabase
    .from("message_occurrences")
    .select("messages!inner(id)")
    .eq("occurrence_id", occurrenceId)
    .eq("messages.kind", GUARDIAN_UNPAID_KIND)
    .eq("messages.guardian_id", guardianId)
    .limit(1);
  if (already && already.length > 0) {
    refresh();
    return { status: "saved" };
  }

  const body = guardianUnpaidNotice({
    elderName: elder.call_name,
    d0: occ.d0,
    institution: item.institution,
    itemName: item.name,
    hideItemName: elder.hide_item_name,
    days,
  });
  if (findForbidden(body).length > 0) {
    return { status: "error", message: "문안에 쓰면 안 되는 말이 있어요." };
  }

  const { data: message, error } = await supabase
    .from("messages")
    .insert({
      operator_id: access.user.id,
      elder_id: occ.elder_id,
      guardian_id: guardianId,
      kind: GUARDIAN_UNPAID_KIND,
      send_date: today,
      send_time: nowTimeKst(),
      body,
      status: "sent",
      channel: "sender_phone",
      sent_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !message) {
    return { status: "error", message: withCode(SAVE_FAILED, error) };
  }
  const { error: linkError } = await supabase
    .from("message_occurrences")
    .insert({ message_id: message.id, occurrence_id: occurrenceId, operator_id: access.user.id });
  if (linkError) {
    return { status: "error", message: withCode(SAVE_FAILED, linkError) };
  }
  refresh();
  return { status: "saved" };
}
