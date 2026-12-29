"use client";

import Link from "next/link";
import { useAction } from "@/lib/use-action";
import {
  markNoReplyGuardianSent,
  markStopGuardianSent,
  markUnpaidGuardianSent,
  undoGuardianSent,
} from "./help-actions";
import { CallButton } from "./call-button";
import { SmsRow } from "./sms-row";
import { ErrorText } from "@/components/ui";
import type { HelpGuardian } from "./help-card";
import { TODO_GUARDIAN_DONE, TODO_GUARDIAN_ONE_LEFT } from "@/lib/messages";

export type GuardianCardProps = {
  key: string;
  // 무엇을 알리는 문자인가: 미납 7일째(회차), 아예 멈추심(S14), 답 없음(S18, 어르신마다)
  about: { kind: "unpaid"; occurrenceId: string } | { kind: "stopped" } | { kind: "no_reply" };
  elderId: string;
  doText: string; // 굵은 할 일 줄
  text: string; // 윗줄: 누가 · 무엇 · 언제 — 어르신 말씀 · 7일째
  smsText: string; // 보낼 문자 (서버가 만든 것)
  warning?: string; // 맨 위에 먼저 보일 사실 (S18: 알림이 안 닿는 중이면)
  urgent?: boolean; // 25·45일째 '급해요' (S19): 테두리를 더 굵게
  call?: { phone: string; label: string }; // 먼저 어르신께 전화할 칸이면 (S18 알림 안 닿음)
  guardians: HelpGuardian[];
};

// '지금 할 일': 안 나갔다고 하신 회차의 안부 전화 부탁 문자 (S17 7일째, S19 14·25·45일째), 답 없음 안부 (S18), 아예 멈추셨다는 문자 (S14).
// 한 회차 한 칸. 카드 안에 버튼이 있어 '›'는 윗줄에만 (도와주세요 칸과 같은 방식).
// 문자 보내기는 발신인 휴대폰의 문자 앱을 연다. 앱이 대신 보내지 않는다 (D22).
export function GuardianCard({
  about,
  elderId,
  doText,
  text,
  smsText,
  warning,
  urgent,
  call,
  guardians,
}: Omit<GuardianCardProps, "key">) {
  const { busy, error, run } = useAction();
  const left = guardians.filter((g) => !g.sentTime).length;
  // 모두 '보냄'으로 적었으면 그날 안에는 회색 '한 일' 모양으로 남긴다 (되돌릴 자리, 12/23 UX 검토)
  const done = left === 0;

  // 다 보낸 칸은 작게: 한 줄 + 지정인마다 '보냈다고 적었어요'와 되돌리기만 (12/23 UX 검토)
  if (done) {
    return (
      <div
        data-testid="guardian-card"
        className="flex flex-col gap-2 rounded border border-gray-400 p-3 text-gray-600"
      >
        <p>
          {text}: {TODO_GUARDIAN_DONE}
        </p>
        <ul className="flex flex-col gap-2">
          {guardians.map((g) => (
            <SmsRow
              key={g.id}
              guardian={g}
              smsText={smsText}
              busy={busy}
              onMark={() => {}}
              onUndo={(messageId) => run(() => undoGuardianSent(messageId))}
            />
          ))}
        </ul>
        {error && <ErrorText small>{error}</ErrorText>}
      </div>
    );
  }

  return (
    <div
      data-testid="guardian-card"
      className={`flex flex-col gap-3 rounded border-black p-3 ${urgent ? "border-4" : "border-2"}`}
    >
      {warning && <p className="font-bold">{warning}</p>}
      <Link
        href={`/elders/${elderId}#answers`}
        className="flex items-center gap-3 font-bold active:bg-gray-200"
      >
        <span className="flex-1">{text}</span>
        <span aria-hidden="true" className="text-3xl leading-none">
          ›
        </span>
      </Link>
      <p className="font-bold">{doText}</p>
      {call && <CallButton {...call} />}

      {/* 무엇을 보내는지 그대로 본다 (지킬 것 1) */}
      <p className="whitespace-pre-line rounded border border-gray-300 bg-white p-2 text-gray-900">
        {smsText}
      </p>

      <ul className="flex flex-col gap-2">
        {guardians.map((g) => (
          <SmsRow
            key={g.id}
            guardian={g}
            smsText={smsText}
            busy={busy}
            onMark={() =>
              run(() =>
                about.kind === "unpaid"
                  ? markUnpaidGuardianSent(about.occurrenceId, g.id)
                  : about.kind === "no_reply"
                    ? markNoReplyGuardianSent(elderId, g.id)
                    : markStopGuardianSent(elderId, g.id),
              )
            }
            onUndo={(messageId) => run(() => undoGuardianSent(messageId))}
          />
        ))}
      </ul>
      {left === 1 && guardians.length > 1 && <p className="text-sm">{TODO_GUARDIAN_ONE_LEFT}</p>}

      {error && <ErrorText small>{error}</ErrorText>}
    </div>
  );
}
