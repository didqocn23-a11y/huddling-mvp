"use client";

import { useActionState } from "react";
import {
  createConnectCode,
  revokeDevice,
  sendTestPush,
  type ConnectCodeState,
  type TestPushState,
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

const initialTestState: TestPushState = { status: "idle" };

// 시험 알림 보내기 (S10). 어르신 휴대폰에 '통장안부' 알림이 뜨는지 함께 본다.
export function TestPushButton({ deviceId }: { deviceId: string }) {
  const [state, formAction, pending] = useActionState(
    async () => sendTestPush(deviceId),
    initialTestState,
  );
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-green-700 px-2 py-1 text-sm text-green-800 disabled:opacity-50"
      >
        {pending ? "보내는 중…" : "시험 알림 보내기"}
      </button>
      {state.status === "sent" && (
        <p role="status" className="text-sm text-green-800">
          보냈어요. 휴대폰에 알림이 왔는지 봐 주세요.
        </p>
      )}
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
    </form>
  );
}
