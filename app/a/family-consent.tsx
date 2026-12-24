"use client";

import { useRouter } from "next/navigation";
import {
  FAMILY_SHARE_OK,
  FAMILY_SHARE_SAFE,
  familyShareNo,
  familyShareNote,
  type Sender,
} from "@/lib/messages";
import { ELDER_MAIN, tapFeedback } from "@/components/elder-ui";
import { useAction } from "@/lib/use-action";
import { agreeFamily } from "./actions";

// 가족 모드: 처음 연결하신 뒤 한 번만 (D35 2단계). 자녀가 같이 본다는 것을 아시고 고르시게 한다 (D13).
// [괜찮아요]를 누르시기 전에는 물음 알림이 가지 않는다.
export function FamilyConsent({ sender }: { sender: Sender }) {
  const router = useRouter();
  const { busy: sending, error, run } = useAction();

  async function agree() {
    tapFeedback();
    const result = await run(agreeFamily);
    if (result.status === "ok") router.refresh();
  }

  return (
    <div
      data-testid="family-consent"
      className="flex flex-col gap-4 rounded-lg border-4 border-black p-4"
    >
      <p className="text-2xl font-bold leading-snug">
        {familyShareNote(sender)}
      </p>
      <p className="text-2xl leading-snug">{FAMILY_SHARE_SAFE}</p>
      <button
        type="button"
        disabled={sending}
        onClick={agree}
        className={ELDER_MAIN}
      >
        {FAMILY_SHARE_OK}
      </button>
      <p className="text-2xl leading-snug">{familyShareNo(sender)}</p>
      {error && (
        <p role="alert" className="text-2xl font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
