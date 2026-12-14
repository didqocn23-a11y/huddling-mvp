"use client";

import { useState } from "react";
import Link from "next/link";
import { markGuardianSent, markHelpHandled } from "./help-actions";
import { Button, ErrorText } from "@/components/ui";
import {
  HELP_HANDLED,
  HELP_NO_GUARDIAN,
  SMS_MARK_SENT,
  SMS_OPEN,
  SMS_SENT,
  TODO_HELP,
} from "@/lib/messages";

export type HelpGuardian = {
  id: string;
  name: string;
  phone: string;
  maskedPhone: string;
  sentTime: string | null; // '보냄'을 누른 때 (한국 시간 글)
};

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<{ status: string; message?: string }>) {
    setBusy(true);
    setError(null);
    const result = await action();
    setBusy(false);
    if (result.status === "error") setError(result.message ?? null);
  }

  return (
    <div
      role="alert"
      data-testid="help-card"
      className="flex flex-col gap-3 rounded border-2 border-red-700 bg-red-50 p-3 text-red-950"
    >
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
          <p className="rounded bg-white p-2 text-gray-900">{smsText}</p>
          <ul className="flex flex-col gap-2">
            {guardians.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-2">
                <span>
                  {g.name}님 {g.maskedPhone}
                </span>
                <a
                  href={`sms:${g.phone}?body=${encodeURIComponent(smsText)}`}
                  className="rounded bg-black px-3 py-1 text-white"
                >
                  {SMS_OPEN}
                </a>
                {g.sentTime ? (
                  <span className="text-sm text-green-800">
                    {SMS_SENT} ({g.sentTime})
                  </span>
                ) : (
                  <Button
                    variant="secondary"
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => markGuardianSent(helpRequestId, g.id))}
                  >
                    {SMS_MARK_SENT}
                  </Button>
                )}
              </li>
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
