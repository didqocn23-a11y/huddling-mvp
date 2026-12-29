"use client";

import Link from "next/link";
import { useAction } from "@/lib/use-action";
import { pickMonthItem } from "./month-actions";
import { Button, ErrorText } from "@/components/ui";
import { CallButton } from "./call-button";
import { MONTH_END_ITEMS_FAILED, MONTH_END_NOT_BILL, SCREEN_RELOAD } from "@/lib/messages";

export type MonthCheckCardProps = {
  checkId: string;
  elderId: string;
  text: string; // 윗줄: 김순자님 — 마지막 날: …
  todo: string; // 굵은 할 일 줄
  phone: string | null;
  choices: { occurrenceId: string; label: string }[] | null; // null: 못 불러옴 / 그달 회차 (관리비 12월 15일 …)
};

// '지금 할 일': 마지막 날 물음에 '왔어요'·'모르겠어요'라고 하셨다 (S20, D11, 12/16 UX 검토).
// 발신인이 전화로 여쭌 뒤 어느 항목인지 고른다. 고르면 그 회차가 '미납 확인'이 된다.
// 아니었으면 [아니었어요]로 끝낸다. S17 칸과 같은 모양 (진한 테두리, 윗줄만 링크).
export function MonthCheckCard({ checkId, elderId, text, todo, phone, choices }: MonthCheckCardProps) {
  const { busy, error, run } = useAction();

  return (
    <div
      data-testid="month-check-card"
      className="flex flex-col gap-3 rounded border-2 border-black p-3"
    >
      <Link
        href={`/elders/${elderId}#answers`}
        className="flex items-center gap-3 font-bold active:bg-gray-200"
      >
        <span className="flex-1">{text}</span>
        <span aria-hidden="true" className="text-3xl leading-none">
          ›
        </span>
      </Link>
      <p className="font-bold">{todo}</p>
      {phone && <CallButton phone={phone} />}
      {choices === null ? (
        <>
          <ErrorText>{MONTH_END_ITEMS_FAILED}</ErrorText>
          <Button
            variant="secondary"
            type="button"
            className="self-start"
            onClick={() => window.location.reload()}
          >
            {SCREEN_RELOAD}
          </Button>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          {choices.map((c) => (
            <Button
              key={c.occurrenceId}
              type="button"
              disabled={busy}
              onClick={() => run(() => pickMonthItem(checkId, c.occurrenceId))}
            >
              {c.label}
            </Button>
          ))}
          <Button
            variant="secondary"
            type="button"
            disabled={busy}
            onClick={() => run(() => pickMonthItem(checkId, null))}
          >
            {MONTH_END_NOT_BILL}
          </Button>
        </div>
      )}
      {error && <ErrorText small>{error}</ErrorText>}
    </div>
  );
}
