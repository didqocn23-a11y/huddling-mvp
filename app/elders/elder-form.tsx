"use client";

import { useActionState, useState } from "react";
import { AGE_BANDS, CONTACT_TIMES, type ElderFormValues } from "@/lib/elders";
import type { ElderFormState } from "./actions";
import { Button, ErrorText, Field, INPUT_CLASS, SavedText } from "@/components/ui";

type Props = {
  action: (prev: ElderFormState, formData: FormData) => Promise<ElderFormState>;
  submitLabel: string;
  initial: ElderFormValues;
  // 접는 한 줄 (어르신 목록의 새 어르신 등록, 12/23 사용자·UX 검토). 처음 펼칠지.
  fold?: { title: string; openFirst: boolean };
};

const initialState: ElderFormState = { status: "idle" };

export function ElderForm({ action, submitLabel, initial, fold }: Props) {
  const [state, formAction, pending] = useActionState(action, initialState);
  // 등록하면 접고, 고칠 것이 있으면 펼친 채 둔다 (결과가 바뀐 그 순간에만)
  const [open, setOpen] = useState(fold?.openFirst ?? true);
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.status === "saved") setOpen(false);
    if (state.status === "error") setOpen(true);
  }
  // 오류가 나면 방금 넣은 값을 그대로 다시 보여 준다
  const v = state.status === "error" ? { ...initial, ...state.values } : initial;
  // 저장할 때마다 입력칸을 새로 그린다 (등록 뒤에는 빈 칸으로)
  const formKey = state.status === "saved" ? state.message : "form";

  const form = (
    <form
      key={formKey}
      action={formAction}
      className="flex flex-col gap-3 rounded border border-gray-300 p-3"
    >
      <Field label="부르는 이름">
        <input
          name="call_name"
          defaultValue={v.call_name ?? ""}
          placeholder="예: 김순자"
          className={INPUT_CLASS}
        />
      </Field>

      <Field label="내 이름">
        <input
          name="sender_label"
          defaultValue={v.sender_label ?? ""}
          placeholder="예: 이손수"
          className={INPUT_CLASS}
        />
      </Field>

      <Field label="전화번호">
        <input
          name="phone"
          type="tel"
          inputMode="numeric"
          defaultValue={v.phone ?? ""}
          placeholder="01012345678"
          className={INPUT_CLASS}
        />
      </Field>

      <Field label="연락 편한 시간">
        <select
          name="contact_time"
          defaultValue={v.contact_time ?? "19:00"}
          className={INPUT_CLASS}
        >
          {CONTACT_TIMES.map((time) => (
            <option key={time} value={time}>
              {time}
            </option>
          ))}
        </select>
      </Field>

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
          아니요
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-1 rounded bg-gray-50 p-2">
        <legend className="font-medium">실험 표시 (비워 둬도 돼요)</legend>
        <select name="age_band" defaultValue={v.age_band ?? ""} className={INPUT_CLASS}>
          <option value="">나이대 모름</option>
          {AGE_BANDS.map((band) => (
            <option key={band.value} value={band.value}>
              {band.label}
            </option>
          ))}
        </select>
        <label className="flex gap-2">
          <input type="checkbox" name="lives_alone" defaultChecked={v.lives_alone === "on"} />
          혼자 사심
        </label>
        <label className="flex gap-2">
          <input type="checkbox" name="vision_hearing" defaultChecked={v.vision_hearing === "on"} />
          눈·귀가 불편하심
        </label>
      </fieldset>

      {state.status === "error" && <ErrorText>{state.message}</ErrorText>}
      {!fold && state.status === "saved" && <SavedText>{state.message}</SavedText>}

      <Button type="submit" disabled={pending}>
        {pending ? "저장하는 중…" : submitLabel}
      </Button>
    </form>
  );
  if (!fold) return form;
  return (
    <div className="flex flex-col gap-2">
      {/* 접혀도 결과가 보이게 접는 줄 위에 */}
      {state.status === "saved" && <SavedText>{state.message}</SavedText>}
      <details
        open={open}
        onToggle={(e) => setOpen(e.currentTarget.open)}
        className="rounded border border-gray-300"
      >
        <summary className="cursor-pointer list-none p-3 font-bold [&::-webkit-details-marker]:hidden">
          {fold.title}
        </summary>
        <div className="p-3 pt-0">{form}</div>
      </details>
    </div>
  );
}
