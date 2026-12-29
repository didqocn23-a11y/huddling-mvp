"use client";

import { useState } from "react";
import { keepInputs, useFormAction } from "@/lib/use-form-action";
import {
  sendLoginLink,
  verifyLoginCode,
  type CodeState,
  type LoginState,
} from "./actions";
import { Button, ErrorText, INPUT_CLASS, SavedText } from "@/components/ui";
import {
  LOGIN_BUTTON,
  LOGIN_CHECKING,
  LOGIN_CODE_LABEL,
  LOGIN_LINK_FAILED,
  LOGIN_OTHER_EMAIL,
  LOGIN_RESEND,
  LOGIN_RESENT,
  LOGIN_SEND,
  loginSent,
} from "@/lib/messages";

const initialState: LoginState = { status: "idle" };
const initialCode: CodeState = { status: "idle" };

// 이메일 넣기 → 메일로 받은 숫자 넣기 (D40)
export function LoginForm({ linkError }: { linkError: boolean }) {
  const [email, setEmail] = useState<string | null>(null);
  const [state, formAction, pending] = useFormAction(sendLoginLink, initialState);
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.status === "sent") setEmail(state.email);
  }

  if (email) return <CodeForm email={email} onOtherEmail={() => setEmail(null)} />;

  return (
    <form action={formAction} onReset={keepInputs} className="flex flex-col gap-3">
      {linkError && state.status === "idle" && (
        <p role="alert" className="rounded border p-3">
          {LOGIN_LINK_FAILED}
        </p>
      )}
      <label htmlFor="email" className="font-medium">
        이메일
      </label>
      <input
        id="email"
        name="email"
        type="text"
        inputMode="email"
        autoComplete="email"
        defaultValue={state.status === "error" ? state.email : ""}
        className={INPUT_CLASS}
        placeholder="you@example.com"
      />
      {state.status === "error" && <ErrorText>{state.message}</ErrorText>}
      <Button type="submit" disabled={pending}>
        {pending ? "보내는 중…" : LOGIN_SEND}
      </Button>
    </form>
  );
}

function CodeForm({ email, onOtherEmail }: { email: string; onOtherEmail: () => void }) {
  const [state, formAction, pending] = useFormAction(
    verifyLoginCode.bind(null, email),
    initialCode,
  );
  const [again, resendAction, resending] = useFormAction(sendLoginLink, initialState);

  return (
    <div className="flex flex-col gap-6">
      <form action={formAction} onReset={keepInputs} className="flex flex-col gap-3">
        <SavedText>{again.status === "sent" ? LOGIN_RESENT : loginSent(email)}</SavedText>
        <label htmlFor="code" className="font-medium">
          {LOGIN_CODE_LABEL}
        </label>
        <input
          id="code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={12}
          autoFocus
          className={`${INPUT_CLASS} text-2xl tracking-[0.2em]`}
        />
        {state.status === "error" && <ErrorText>{state.message}</ErrorText>}
        <Button type="submit" disabled={pending}>
          {pending ? LOGIN_CHECKING : LOGIN_BUTTON}
        </Button>
      </form>
      <div className="flex flex-col gap-2">
        {again.status === "error" && <ErrorText>{again.message}</ErrorText>}
        <div className="flex flex-wrap gap-2">
          <form action={resendAction}>
            <input type="hidden" name="email" value={email} />
            <Button variant="secondary" type="submit" disabled={resending}>
              {resending ? "보내는 중…" : LOGIN_RESEND}
            </Button>
          </form>
          <Button variant="secondary" type="button" onClick={onOtherEmail}>
            {LOGIN_OTHER_EMAIL}
          </Button>
        </div>
      </div>
    </div>
  );
}
