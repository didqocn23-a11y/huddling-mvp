"use client";

import { useFormAction } from "@/lib/use-form-action";
import { resumeElder, stopElder, type ResumeState } from "../actions";
import { Button, ErrorText, SavedText } from "@/components/ui";
import {
  RESUME_BUTTON,
  SENDER_STOP_BUTTON,
  SENDER_STOP_CONFIRM,
} from "@/lib/messages";

const initialState: ResumeState = { status: "idle" };

// 상태 줄의 버튼 하나 (D12, 12/24): 진행 중이면 [알림 멈추기], 쉼·멈춤이면 [다시 시작].
// 한 컴포넌트라서 누른 뒤 버튼이 바뀌어도 "멈췄어요"·"다시 시작했어요"가 남는다 (12/24 화면 확인 35).
// 실수로 누르지 않게 한 번 묻는다.
export function StatusButton({
  elderId,
  active,
}: {
  elderId: string;
  active: boolean;
}) {
  const [state, formAction, pending] = useFormAction(
    async () => (active ? stopElder(elderId) : resumeElder(elderId)),
    initialState,
  );

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        const ask = active
          ? SENDER_STOP_CONFIRM
          : "어르신이 다시 받고 싶다고 하셨나요? 다음 물음부터 나가요.";
        if (!window.confirm(ask)) e.preventDefault();
      }}
      className="flex flex-col gap-1"
    >
      <Button variant="secondary" type="submit" disabled={pending}>
        {pending ? "바꾸는 중…" : active ? SENDER_STOP_BUTTON : RESUME_BUTTON}
      </Button>
      {state.status === "error" && <ErrorText small>{state.message}</ErrorText>}
      {state.status === "saved" && <SavedText>{state.message}</SavedText>}
    </form>
  );
}
