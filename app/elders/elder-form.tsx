"use client";

import { useActionState } from "react";
import { AGE_BANDS, CONTACT_TIMES, type ElderFormValues } from "@/lib/elders";
import type { ElderFormState } from "./actions";

type Props = {
  action: (prev: ElderFormState, formData: FormData) => Promise<ElderFormState>;
  submitLabel: string;
  initial: ElderFormValues;
  // 고치기 화면: 전화번호는 바꿀 때만 입력한다
  phoneHint?: string;
};

const initialState: ElderFormState = { status: "idle" };

export function ElderForm({ action, submitLabel, initial, phoneHint }: Props) {
  const [state, formAction, pending] = useActionState(action, initialState);
  // 오류가 나면 방금 넣은 값을 그대로 다시 보여 준다
  const v = state.status === "error" ? { ...initial, ...state.values } : initial;
  // 저장할 때마다 입력칸을 새로 그린다 (등록 뒤에는 빈 칸으로)
  const formKey = state.status === "saved" ? state.message : "form";

  return (
    <form
      key={formKey}
      action={formAction}
      className="flex flex-col gap-3 rounded border border-gray-300 p-3"
    >
      <label className="flex flex-col gap-1">
        <span className="font-medium">부르는 이름</span>
        <input
          name="call_name"
          defaultValue={v.call_name ?? ""}
          placeholder="예: 김순자"
          className="rounded border border-gray-400 px-3 py-2"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-medium">전화번호</span>
        <input
          name="phone"
          type="tel"
          inputMode="numeric"
          defaultValue={v.phone ?? ""}
          placeholder={phoneHint ?? "01012345678"}
          className="rounded border border-gray-400 px-3 py-2"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-medium">연락 편한 시간</span>
        <select
          name="contact_time"
          defaultValue={v.contact_time ?? "19:00"}
          className="rounded border border-gray-400 px-3 py-2"
        >
          {CONTACT_TIMES.map((time) => (
            <option key={time} value={time}>
              {time}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="flex flex-col gap-1">
        <legend className="font-medium">지정인 첫 알림</legend>
        <label className="flex gap-2">
          <input
            type="radio"
            name="first_notice_days"
            value="7"
            defaultChecked={(v.first_notice_days ?? "7") !== "14"}
          />
          1주 (기본)
        </label>
        <label className="flex gap-2">
          <input
            type="radio"
            name="first_notice_days"
            value="14"
            defaultChecked={v.first_notice_days === "14"}
          />
          2주
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="font-medium">아예 멈추시면 지정인에게 알릴까요?</legend>
        <label className="flex gap-2">
          <input
            type="radio"
            name="notify_on_stop"
            value="yes"
            defaultChecked={v.notify_on_stop === "yes"}
          />
          예
        </label>
        <label className="flex gap-2">
          <input
            type="radio"
            name="notify_on_stop"
            value="no"
            defaultChecked={v.notify_on_stop !== "yes"}
          />
          아니오
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-1 rounded bg-gray-50 p-2">
        <legend className="font-medium">실험 표시 (비워 둬도 돼요)</legend>
        <select
          name="age_band"
          defaultValue={v.age_band ?? ""}
          className="rounded border border-gray-400 px-3 py-2"
        >
          <option value="">나이대 모름</option>
          {AGE_BANDS.map((band) => (
            <option key={band.value} value={band.value}>
              {band.label}
            </option>
          ))}
        </select>
        <label className="flex gap-2">
          <input
            type="checkbox"
            name="lives_alone"
            defaultChecked={v.lives_alone === "on"}
          />
          혼자 사심
        </label>
        <label className="flex gap-2">
          <input
            type="checkbox"
            name="vision_hearing"
            defaultChecked={v.vision_hearing === "on"}
          />
          눈·귀가 불편하심
        </label>
      </fieldset>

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
        {pending ? "저장하는 중…" : submitLabel}
      </button>
    </form>
  );
}
