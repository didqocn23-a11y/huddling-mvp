"use client";

import { useActionState } from "react";
import { resumeElder, type ResumeState } from "../actions";
import { Button, ErrorText, SavedText } from "@/components/ui";
import { RESUME_BUTTON } from "@/lib/messages";

const initialState: ResumeState = { status: "idle" };

// 쉬시거나 멈추신 어르신 '다시 시작' (S14). 실수로 누르지 않게 한 번 묻는다.
export function ResumeButton({ elderId }: { elderId: string }) {
  const [state, formAction, pending] = useActionState(
    () => resumeElder(elderId),
    initialState,
  );

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (
          !window.confirm(
            "어르신이 다시 받고 싶다고 하셨나요? 다음 물음부터 나가요.",
          )
        ) {
          e.preventDefault();
        }
      }}
      className="flex flex-col gap-1"
    >
      <Button variant="secondary" type="submit" disabled={pending}>
        {pending ? "바꾸는 중…" : RESUME_BUTTON}
      </Button>
      {state.status === "error" && <ErrorText small>{state.message}</ErrorText>}
      {state.status === "saved" && <SavedText>{state.message}</SavedText>}
    </form>
  );
}
