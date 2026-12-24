"use client";

import { useActionState } from "react";
import { stopElder, type ResumeState } from "../actions";
import { Button, ErrorText, SavedText } from "@/components/ui";
import { SENDER_STOP_BUTTON, SENDER_STOP_CONFIRM } from "@/lib/messages";

const initialState: ResumeState = { status: "idle" };

// 진행 중인 어르신 [알림 멈추기] (D12 고침, 12/24). 다시 시작과 짝: 한 번 묻는다.
export function StopButton({ elderId }: { elderId: string }) {
  const [state, formAction, pending] = useActionState(
    () => stopElder(elderId),
    initialState,
  );

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(SENDER_STOP_CONFIRM)) e.preventDefault();
      }}
      className="flex flex-col gap-1"
    >
      <Button variant="secondary" type="submit" disabled={pending}>
        {pending ? "바꾸는 중…" : SENDER_STOP_BUTTON}
      </Button>
      {state.status === "error" && <ErrorText small>{state.message}</ErrorText>}
      {state.status === "saved" && <SavedText>{state.message}</SavedText>}
    </form>
  );
}
