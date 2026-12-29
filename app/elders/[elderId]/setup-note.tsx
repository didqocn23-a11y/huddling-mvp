import { LINK_BUTTON_CLASS } from "@/components/ui";
import { SETUP_DO, SETUP_NOT_YET } from "@/lib/messages";
import type { SetupStep } from "@/lib/setup-steps";

// 어르신 상세 맨 위: 안부 알림이 가기 전에 남은 일 한 가지 (D40). '오늘'과 같은 두 줄.
export function SetupNote({ step }: { step: SetupStep }) {
  return (
    <a
      href={step === "item" ? "#items" : "#connect"}
      data-testid="detail-setup"
      className={`${LINK_BUTTON_CLASS} w-full flex-col !items-start gap-1 !border-2 p-3`}
    >
      <span>{SETUP_NOT_YET}</span>
      <span className="font-bold">{SETUP_DO[step]}</span>
    </a>
  );
}
