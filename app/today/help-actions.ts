"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid, requireUser, updateOwned, withCode } from "@/lib/action-helpers";
import { one, type ActionState } from "@/lib/form";
import {
  SAVE_FAILED,
  SMS_UNDO_TOO_LATE,
  findForbidden,
  guardianHelpText,
  guardianStoppedText,
  guardianNoReplyNotice,
  guardianUnpaidNotice,
} from "@/lib/messages";
import {
  GUARDIAN_STOPPED_KIND,
  GUARDIAN_UNPAID_KIND,
  stopNoticeDue,
  unpaidNotice,
} from "@/lib/guardian-notice";
import { nowTimeKst, toKstDate, todayKst } from "@/lib/dates";
import { GUARDIAN_NO_REPLY_KIND } from "@/lib/guardian-notice";
import { loadNoReply } from "@/lib/no-reply";
import { STOP_NOTICE_DAYS, addDays } from "@/lib/schedule";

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
    .eq("status", "sent")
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
  // 이 회차에 이미 보낸 지정인 문자 (단계 계산, S19)
  const { data: sentRows, error: sentError } = await supabase
    .from("message_occurrences")
    .select("messages!inner(guardian_id, send_date, kind, status)")
    .eq("occurrence_id", occurrenceId)
    .eq("messages.kind", GUARDIAN_UNPAID_KIND)
    .eq("messages.status", "sent");
  if (sentError) return { status: "error", message: withCode(SAVE_FAILED, sentError) };
  const sent = (sentRows ?? [])
    .map((r) => one(r.messages) as { guardian_id: string | null; send_date: string } | null)
    .filter((m): m is { guardian_id: string; send_date: string } => Boolean(m?.guardian_id));
  const notice = unpaidNotice(occ, elder, today, sent);
  const { due, days } = notice;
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

  // 이 단계에 이미 '보냄'을 눌렀으면 다시 남기지 않는다
  if (notice.doneFor(guardianId)) {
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
    urgent: notice.urgent,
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

// S14: 아예 멈추셨다고 지정인께 문자를 보낸 뒤 '보냄'을 누른다. 어르신이 '예'로 해 두셨을 때만,
// 멈춘 날부터 7일 안에, 본인이 동의한 지정인에게만. 멈춤 한 번에 지정인마다 한 번.
export async function markStopGuardianSent(
  elderId: string,
  guardianId: string,
): Promise<HelpActionState> {
  const notFound = "어르신을 찾을 수 없어요. 새로고침해 주세요.";
  const access = await requireUser({ value: elderId, badMessage: notFound });
  if (!access.ok) return { status: "error", message: access.message };
  if (!isUuid(guardianId)) return { status: "error", message: notFound };

  const supabase = await createClient();
  const { data: elder } = await supabase
    .from("elders")
    .select("id, call_name, status, stopped_at, notify_on_stop, sample_consent_date")
    .eq("id", elderId)
    .maybeSingle();
  if (!elder) return { status: "error", message: notFound };

  const today = todayKst();
  if (
    !stopNoticeDue(elder, addDays(today, -STOP_NOTICE_DAYS), toKstDate) ||
    !elder.sample_consent_date
  ) {
    return {
      status: "error",
      message: "지금은 지정인 문자를 보낼 때가 아니에요. 새로고침해 주세요.",
    };
  }

  const { data: guardian } = await supabase
    .from("guardians")
    .select("id")
    .eq("id", guardianId)
    .eq("elder_id", elderId)
    .not("consent_date", "is", null)
    .maybeSingle();
  if (!guardian) return { status: "error", message: "동의한 지정인이 아니에요." };

  // 이번 멈춤 뒤에 이미 '보냄'을 눌렀으면 다시 남기지 않는다
  const { data: already } = await supabase
    .from("messages")
    .select("id")
    .eq("elder_id", elderId)
    .eq("guardian_id", guardianId)
    .eq("kind", GUARDIAN_STOPPED_KIND)
    .eq("status", "sent")
    .gte("sent_at", elder.stopped_at as string)
    .limit(1);
  if (already && already.length > 0) {
    refresh();
    return { status: "saved" };
  }

  const body = guardianStoppedText(elder.call_name);
  if (findForbidden(body).length > 0) {
    return { status: "error", message: "문안에 쓰면 안 되는 말이 있어요." };
  }

  const { error } = await supabase.from("messages").insert({
    operator_id: access.user.id,
    elder_id: elderId,
    guardian_id: guardianId,
    kind: GUARDIAN_STOPPED_KIND,
    send_date: today,
    send_time: nowTimeKst(),
    body,
    status: "sent",
    channel: "sender_phone",
    sent_at: new Date().toISOString(),
  });
  if (error) return { status: "error", message: withCode(SAVE_FAILED, error) };
  refresh();
  return { status: "saved" };
}

// S18: 다시 여쭤도 답이 없어서 지정인께 안부 전화 부탁 문자를 보낸 뒤 '보냄'을 누른다.
// 어르신마다 한 번, 지정인마다 한 번. 칸에 든 회차 모두에 이어 둔다 (지표 '이어진 답'에 씀).
export async function markNoReplyGuardianSent(
  elderId: string,
  guardianId: string,
): Promise<HelpActionState> {
  const notFound = "어르신을 찾을 수 없어요. 새로고침해 주세요.";
  const access = await requireUser({ value: elderId, badMessage: notFound });
  if (!access.ok) return { status: "error", message: access.message };
  if (!isUuid(guardianId)) return { status: "error", message: notFound };

  const supabase = await createClient();
  const { data: elder } = await supabase
    .from("elders")
    .select("id, call_name, status, paused_month, first_notice_days, sample_consent_date")
    .eq("id", elderId)
    .maybeSingle();
  if (!elder) return { status: "error", message: notFound };

  const today = todayKst();
  const { data: noReply, error: loadError } = await loadNoReply(supabase, [elder], today);
  if (loadError) return { status: "error", message: withCode(SAVE_FAILED, loadError) };
  const due = noReply.get(elderId);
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
    .eq("elder_id", elderId)
    .not("consent_date", "is", null)
    .maybeSingle();
  if (!guardian) return { status: "error", message: "동의한 지정인이 아니에요." };

  // 이미 '보냄'을 눌렀으면 다시 남기지 않는다
  if (due.sent.has(guardianId)) {
    refresh();
    return { status: "saved" };
  }

  const body = guardianNoReplyNotice(elder.call_name, due.days, due.partial);
  if (findForbidden(body).length > 0) {
    return { status: "error", message: "문안에 쓰면 안 되는 말이 있어요." };
  }

  const { data: message, error } = await supabase
    .from("messages")
    .insert({
      operator_id: access.user.id,
      elder_id: elderId,
      guardian_id: guardianId,
      kind: GUARDIAN_NO_REPLY_KIND,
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
  const { error: linkError } = await supabase.from("message_occurrences").insert(
    due.occurrenceIds.map((occurrenceId) => ({
      message_id: message.id,
      occurrence_id: occurrenceId,
      operator_id: access.user.id,
    })),
  );
  if (linkError) {
    return { status: "error", message: withCode(SAVE_FAILED, linkError) };
  }
  refresh();
  return { status: "saved" };
}

// 지정인 문자 '보냄'을 되돌린다 (12/23 사용자·UX 검토: 잘못 눌렀거나 문자 앱만 열고 안 보냈을 때).
// 오늘 적은 것만. 기록은 지우지 않고 '취소됨'으로 바꾼다 (DB 권한은 미리 보기만 지우게 한다).
// 보낸 문자를 세는 곳(다음 단계 계산, 어르신 화면 안내, 실험 결과)은 모두 '보냄'만 센다.
const GUARDIAN_SMS_KINDS = [
  "help_guardian",
  GUARDIAN_UNPAID_KIND,
  GUARDIAN_STOPPED_KIND,
  GUARDIAN_NO_REPLY_KIND,
];
export async function undoGuardianSent(messageId: string): Promise<HelpActionState> {
  const notFound = "이 기록을 찾을 수 없어요. 새로고침해 주세요.";
  const access = await requireUser({ value: messageId, badMessage: notFound });
  if (!access.ok) return { status: "error", message: access.message };

  const supabase = await createClient();
  const { data: message } = await supabase
    .from("messages")
    .select("id, kind, guardian_id, status, sent_at")
    .eq("id", messageId)
    .maybeSingle();
  if (!message || !message.guardian_id || !GUARDIAN_SMS_KINDS.includes(message.kind)) {
    return { status: "error", message: notFound };
  }
  if (message.status !== "sent") {
    refresh();
    return { status: "saved" };
  }
  if (!message.sent_at || toKstDate(message.sent_at) !== todayKst()) {
    return { status: "error", message: SMS_UNDO_TOO_LATE };
  }
  const { error } = await supabase
    .from("messages")
    .update({ status: "canceled" })
    .eq("id", messageId)
    .eq("status", "sent");
  if (error) return { status: "error", message: withCode(SAVE_FAILED, error) };
  refresh();
  return { status: "saved" };
}
