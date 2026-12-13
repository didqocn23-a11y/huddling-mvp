"use client";

import { useActionState } from "react";
import { sendLoginLink, type LoginState } from "./actions";
import { Button, ErrorText, INPUT_CLASS } from "@/components/ui";

const initialState: LoginState = { status: "idle" };

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [state, formAction, pending] = useActionState(
    sendLoginLink,
    initialState,
  );

  if (state.status === "sent") {
    return (
      <p className="rounded border border-green-600 bg-green-50 p-3 text-green-800">
        {state.email}로 메일을 보냈어요. 메일함을 확인해 주세요.
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {linkError && state.status === "idle" && (
        <p className="rounded border border-red-600 bg-red-50 p-3 text-red-800">
          링크가 만료됐어요. 이메일을 다시 넣어 주세요.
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
      {state.status === "error" && (
        <ErrorText>{state.message}</ErrorText>
      )}
      <Button
        type="submit"
        disabled={pending}
      >
        {pending ? "보내는 중…" : "로그인 링크 받기"}
      </Button>
    </form>
  );
}
