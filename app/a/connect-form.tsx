"use client";

import { useActionState } from "react";
import {
  CONNECT_BUTTON,
  CONNECT_LABEL,
  CONNECT_SENDING,
  CONNECT_WHO_GIVES,
} from "@/lib/messages";
import { connectWithCode, type ConnectState } from "./actions";
import { forgetSavedPush } from "@/lib/use-push-setup";

const initialState: ConnectState = { status: "idle" };

// 어르신이 연결 코드 6자리를 넣는 칸 (글씨·칸·버튼을 크게)
export function ConnectForm() {
  const [state, formAction, pending] = useActionState(
    connectWithCode,
    initialState,
  );

  return (
    <form
      action={formAction}
      // 새로 연결하면 알림 주소를 꼭 다시 저장하게 한다 (lib/use-push-setup.ts의 하루 건너뛰기)
      onSubmit={() => forgetSavedPush("/a")}
      className="flex flex-col gap-5"
    >
      <label htmlFor="code" className="text-2xl font-bold leading-snug">
        {CONNECT_LABEL}
      </label>
      <input
        id="code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        placeholder="000000"
        className="rounded-lg border-2 border-gray-500 px-4 py-4 text-center text-4xl tracking-[0.4em]"
      />
      {state.status === "error" && (
        <p role="alert" className="text-2xl font-medium">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-black px-4 py-5 text-2xl font-bold text-white disabled:opacity-50"
      >
        {pending ? CONNECT_SENDING : CONNECT_BUTTON}
      </button>
      <p className="text-lg text-gray-600">{CONNECT_WHO_GIVES}</p>
    </form>
  );
}
