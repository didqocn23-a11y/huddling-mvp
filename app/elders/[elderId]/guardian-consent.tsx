"use client";

import { keepInputs, useFormAction } from "@/lib/use-form-action";
import { setGuardianConsent, type SimpleState } from "./guardian-actions";
import { ErrorText } from "@/components/ui";

const initialState: SimpleState = { status: "idle" };

// 지정인 본인 동의 날짜를 넣거나 지운다 (비우고 저장하면 지움)
export function GuardianConsent({
  guardianId,
  consentDate,
}: {
  guardianId: string;
  consentDate: string | null;
}) {
  const [state, formAction, pending] = useFormAction(
    setGuardianConsent.bind(null, guardianId),
    initialState,
  );

  return (
    <form
      action={formAction}
      onReset={keepInputs}
      className="flex flex-wrap items-center gap-2 text-sm"
    >
      <label className="flex items-center gap-1">
        본인 동의한 날
        <input
          name="consent_date"
          type="date"
          defaultValue={consentDate ?? ""}
          className="rounded border border-gray-400 px-2 py-1"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-gray-400 px-2 py-1 disabled:opacity-50"
      >
        {pending ? "저장 중…" : "저장"}
      </button>
      {state.status === "error" && (
        <ErrorText>{state.message}</ErrorText>
      )}
    </form>
  );
}
