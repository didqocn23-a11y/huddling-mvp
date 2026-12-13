"use client";

import { useActionState } from "react";
import { RELATIONS } from "@/lib/guardians";
import type { GuardianFormState } from "./guardian-actions";
import { Button, ErrorText, Field, INPUT_CLASS, SavedText } from "@/components/ui";

type Props = {
  action: (
    prev: GuardianFormState,
    formData: FormData,
  ) => Promise<GuardianFormState>;
};

const initialState: GuardianFormState = { status: "idle" };

export function GuardianForm({ action }: Props) {
  const [state, formAction, pending] = useActionState(action, initialState);
  const v = state.status === "error" ? state.values : {};
  // 저장하면 입력칸을 비운다
  const formKey = state.status === "saved" ? state.message : "form";

  return (
    <form
      key={formKey}
      action={formAction}
      className="flex flex-col gap-3 rounded border border-gray-300 p-3"
    >
      <Field label="지정인 부르는 이름">
        <input
          name="call_name"
          defaultValue={v.call_name ?? ""}
          autoComplete="off"
          placeholder="예: 김영희"
          className={INPUT_CLASS}
        />
      </Field>
      <Field label="지정인 전화번호">
        <input
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={v.phone ?? ""}
          placeholder="01012345678"
          className={INPUT_CLASS}
        />
      </Field>
      <Field label="관계">
        <select
          name="relation"
          defaultValue={v.relation ?? ""}
          className={INPUT_CLASS}
        >
          <option value="">고르세요</option>
          {RELATIONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="지정인 본인이 동의한 날 (나중에 넣어도 돼요)">
        <input
          name="consent_date"
          type="date"
          defaultValue={v.consent_date ?? ""}
          className={INPUT_CLASS}
        />
      </Field>

      {state.status === "error" && (
        <ErrorText>{state.message}</ErrorText>
      )}
      {state.status === "saved" && (
        <SavedText>{state.message}</SavedText>
      )}

      <Button
        type="submit"
        disabled={pending}
      >
        {pending ? "넣는 중…" : "지정인 넣기"}
      </Button>
    </form>
  );
}
