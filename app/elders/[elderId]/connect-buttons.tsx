"use client";

import { useActionState } from "react";
import {
  createConnectCode,
  revokeDevice,
  type ConnectCodeState,
} from "./connect-actions";

const initialState: ConnectCodeState = { status: "idle" };

export function CreateCodeButton({ elderId, hasCode }: { elderId: string; hasCode: boolean }) {
  const [state, formAction, pending] = useActionState(
    async () => createConnectCode(elderId),
    initialState,
  );
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-black px-3 py-2 text-white disabled:opacity-50"
      >
        {pending ? "만드는 중…" : hasCode ? "새 연결 코드 만들기" : "연결 코드 만들기"}
      </button>
      {state.status === "error" && (
        <p role="alert" className="text-red-700">
          {state.message}
        </p>
      )}
    </form>
  );
}

export function RevokeButton({ deviceId }: { deviceId: string }) {
  const [state, formAction, pending] = useActionState(
    async () => revokeDevice(deviceId),
    initialState,
  );
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-gray-400 px-2 py-1 text-sm disabled:opacity-50"
      >
        {pending ? "끊는 중…" : "연결 끊기"}
      </button>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
    </form>
  );
}
