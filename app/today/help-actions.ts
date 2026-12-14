"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid, requireUser, updateOwned, withCode } from "@/lib/action-helpers";
import { findForbidden, guardianHelpText } from "@/lib/messages";
import { nowTimeKst, todayKst } from "@/lib/dates";

export type HelpActionState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; message: string };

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
      message: error ? withCode("저장하지 못했어요.", error) : NOT_FOUND,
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

  const elder = (Array.isArray(help.elders) ? help.elders[0] : help.elders) as
    | { call_name: string }
    | null;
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
    return { status: "error", message: withCode("저장하지 못했어요.", error) };
  }
  refresh();
  return { status: "saved" };
}
