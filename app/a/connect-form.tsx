"use client";

import { useFormAction } from "@/lib/use-form-action";
import {
  CONNECT_BUTTON,
  CONNECT_LABEL,
  CONNECT_SENDING,
  CONNECT_WHO_GIVES,
} from "@/lib/messages";
import { connectWithCode, type ConnectState } from "./actions";
import { forgetSavedPush } from "@/lib/use-push-setup";
import { ELDER_MAIN } from "@/components/elder-ui";

const initialState: ConnectState = { status: "idle" };

// 어르신이 연결 코드 6자리를 넣는 칸 (글씨·칸·버튼을 크게)
export function ConnectForm() {
  const [state, formAction, pending] = useFormAction(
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
        // 인터넷이 끊겨 못 보냈을 때만 적으신 숫자를 남긴다 (틀린 코드는 비운다)
        defaultValue={state.status === "error" ? (state.values?.code ?? "") : ""}
        className="rounded-xl border-2 border-current px-4 py-4 text-center text-4xl tracking-[0.4em]"
      />
      {state.status === "error" && (
        <p role="alert" className="text-2xl font-medium">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className={ELDER_MAIN}
      >
        {pending ? CONNECT_SENDING : CONNECT_BUTTON}
      </button>
      <p className="text-xl">{CONNECT_WHO_GIVES}</p>
    </form>
  );
}
