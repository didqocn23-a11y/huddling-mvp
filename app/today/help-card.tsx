"use client";

import { useAction } from "@/lib/use-action";
import Link from "next/link";
import { markGuardianSent, markHelpHandled, undoGuardianSent } from "./help-actions";
import { SmsRow, type SmsGuardian } from "./sms-row";
import { Button, ErrorText } from "@/components/ui";
import { HELP_HANDLED, HELP_NO_GUARDIAN, TODO_HELP } from "@/lib/messages";

export type HelpGuardian = SmsGuardian;

// '지금 할 일' 맨 위 빨간 칸: 어르신이 "도와주세요"를 누르셨다 (S15, D13).
// 문자 보내기는 발신인 휴대폰의 문자 앱을 연다. 앱이 대신 보내지 않는다 (D22).
export function HelpCard({
  helpRequestId,
  elderId,
  elderName,
  requestedTime,
  smsText,
  guardians,
}: {
  helpRequestId: string;
  elderId: string;
  elderName: string;
  requestedTime: string;
  smsText: string;
  guardians: HelpGuardian[];
}) {
  const { busy, error, run } = useAction();

  return (
    <div role="alert" data-testid="help-card" className="flex flex-col gap-3 rounded border-2 p-3">
      <p className="font-bold">
        <Link href={`/elders/${elderId}`} className="underline">
          {elderName}님
        </Link>
        이 {TODO_HELP} ({requestedTime})
      </p>

      {guardians.length === 0 ? (
        <p>{HELP_NO_GUARDIAN}</p>
      ) : (
        <>
          <p className="whitespace-pre-line rounded bg-white p-2 text-gray-900">{smsText}</p>
          <ul className="flex flex-col gap-2">
            {guardians.map((g) => (
              <SmsRow
                key={g.id}
                guardian={g}
                smsText={smsText}
                busy={busy}
                onMark={() => run(() => markGuardianSent(helpRequestId, g.id))}
                onUndo={(messageId) => run(() => undoGuardianSent(messageId))}
              />
            ))}
          </ul>
        </>
      )}

      {error && <ErrorText small>{error}</ErrorText>}

      <Button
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
