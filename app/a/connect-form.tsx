"use client";

import { useActionState } from "react";
import { connectWithCode, type ConnectState } from "./actions";

const initialState: ConnectState = { status: "idle" };

// 어르신이 연결 코드 6자리를 넣는 칸 (글씨·칸·버튼을 크게)
export function ConnectForm() {
  const [state, formAction, pending] = useActionState(connectWithCode, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <label htmlFor="code" className="text-2xl font-bold leading-snug">
        연결 코드 6자리를 넣어 주세요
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
        <p role="alert" className="text-2xl font-medium text-red-700">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-black px-4 py-5 text-2xl font-bold text-white disabled:opacity-50"
      >
        {pending ? "연결하는 중…" : "연결하기"}
      </button>
      <p className="text-lg text-gray-600">
        6자리 숫자는 가족이나 복지관 담당자처럼 통장안부를 함께 챙겨 드리는 분이 알려 드려요.
      </p>
    </form>
  );
}
