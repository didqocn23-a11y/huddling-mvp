"use client";

import { useActionState } from "react";
import { RELATIONS } from "@/lib/guardians";
import type { GuardianFormState } from "./guardian-actions";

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
      <label className="flex flex-col gap-1">
        <span className="font-medium">지정인 부르는 이름</span>
        <input
          name="call_name"
          defaultValue={v.call_name ?? ""}
          autoComplete="off"
          placeholder="예: 김영희"
          className="rounded border border-gray-400 px-3 py-2"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">지정인 전화번호</span>
        <input
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={v.phone ?? ""}
          placeholder="01012345678"
          className="rounded border border-gray-400 px-3 py-2"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">관계</span>
        <select
          name="relation"
          defaultValue={v.relation ?? ""}
          className="rounded border border-gray-400 px-3 py-2"
        >
          <option value="">고르세요</option>
          {RELATIONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">지정인 본인이 동의한 날 (나중에 넣어도 돼요)</span>
        <input
          name="consent_date"
          type="date"
          defaultValue={v.consent_date ?? ""}
          className="rounded border border-gray-400 px-3 py-2"
        />
      </label>

      {state.status === "error" && (
        <p role="alert" className="text-red-700">
          {state.message}
        </p>
      )}
      {state.status === "saved" && (
        <p role="status" className="text-green-800">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded bg-black px-3 py-2 text-white disabled:opacity-50"
      >
        {pending ? "넣는 중…" : "지정인 넣기"}
      </button>
    </form>
  );
}
