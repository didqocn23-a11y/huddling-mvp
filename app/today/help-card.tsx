"use client";

import { useAction } from "@/lib/use-action";
import Link from "next/link";
import { markGuardianSent, markHelpHandled, undoGuardianSent } from "./help-actions";
import { SmsRow, type SmsGuardian } from "./sms-row";
import { Button, ErrorText } from "@/components/ui";
import { CallButton } from "./call-button";
import {
  callButtonTo,
  HELP_GUARDIANS_FAILED,
  HELP_HANDLED,
  helpNoGuardian,
  josa,
  TODO_HELP,
} from "@/lib/messages";

export type HelpGuardian = SmsGuardian;

// '지금 할 일' 맨 위 빨간 칸: 어르신이 "도와주세요"를 누르셨다 (S15, D13).
// 할 일은 어르신께 전화하는 것이 먼저다. 지정인 문자는 그다음 (12/29 UX 검토).
// 문자 보내기는 발신인 휴대폰의 문자 앱을 연다. 앱이 대신 보내지 않는다 (D22).
export function HelpCard({
  helpRequestId,
  elderId,
  displayName,
  familyTitle,
  phone,
  requestedTime,
  smsText,
  guardians,
}: {
  helpRequestId: string;
  elderId: string;
  displayName: string; // "김순자님" 또는 가족 모드 "어머니"
  familyTitle: string | null;
  phone: string | null;
  requestedTime: string;
  smsText: string;
  guardians: HelpGuardian[] | null; // null: 못 불러옴 (지정인이 없는 것과 다르다)
}) {
  const { busy, error, run } = useAction();

  return (
    <div role="alert" data-testid="help-card" className="flex flex-col gap-3 rounded border-2 p-3">
      <p className="font-bold">
        <Link href={`/elders/${elderId}`} className="underline">
          {displayName}
        </Link>
        {josa(displayName, "이", "가")} {TODO_HELP} ({requestedTime})
      </p>

      <p>{helpNoGuardian(familyTitle)}</p>
      {phone && <CallButton phone={phone} label={callButtonTo(displayName)} urgent />}

      {guardians === null && <ErrorText small>{HELP_GUARDIANS_FAILED}</ErrorText>}
      {guardians && guardians.length > 0 && (
        <>
          <p className="whitespace-pre-line rounded bg-white p-2 text-gray-900">{smsText}</p>
          <ul className="flex flex-col gap-2">
            {guardians.map((g) => (
              <SmsRow
                key={g.id}
                guardian={g}
                smsText={smsText}
                busy={busy}
                quiet
                onMark={() => run(() => markGuardianSent(helpRequestId, g.id))}
                onUndo={(messageId) => run(() => undoGuardianSent(messageId))}
              />
            ))}
          </ul>
        </>
      )}

      {error && <ErrorText small>{error}</ErrorText>}

      <Button
        variant="secondary"
        type="button"
        disabled={busy}
        className="self-start"
        onClick={() => run(() => markHelpHandled(helpRequestId))}
      >
        {HELP_HANDLED}
      </Button>
    </div>
  );
}
