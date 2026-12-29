"use client";

import { keepInputs, useFormAction } from "@/lib/use-form-action";
import { useState } from "react";
import { recordAnswer, type RecordState } from "./answer-actions";
import {
  Button,
  ErrorText,
  Field,
  INPUT_CLASS,
  SavedText,
} from "@/components/ui";
import {
  ANSWER_BUTTONS,
  REASON_CHOICES,
  RECORD_CLOSE,
  RECORD_FIX,
  RECORD_INITIATED_LABEL,
  RECORD_KIND_LABEL,
  RECORD_NO_REASON,
  RECORD_NOTE_HINT,
  RECORD_NOTE_LABEL,
  RECORD_NOTE_MAX,
  RECORD_OPEN,
  RECORD_REASON_LABEL,
  RECORD_SAVE,
  RECORD_SAVED,
} from "@/lib/messages";

const initialState: RecordState = { status: "idle" };

// 회차 하나에 대신 기록하기 / 답 고치기 (S13). 누르면 펼쳐진다.
export function RecordForm({
  occurrenceId,
  hasAnswer,
}: {
  occurrenceId: string;
  hasAnswer: boolean;
}) {
  const [kind, setKind] = useState<string>("");
  const [state, formAction, pending] = useFormAction(
    recordAnswer.bind(null, occurrenceId),
    initialState,
  );
  // 펼친 때의 결과. 그 뒤에 '기록했어요'가 새로 오면 저절로 접힌다.
  const [openedAt, setOpenedAt] = useState<RecordState | null>(null);
  const open =
    openedAt !== null && !(state.status === "saved" && state !== openedAt);

  if (!open) {
    return (
      <div className="flex flex-col items-start gap-1">
        <Button
          variant="secondary"
          type="button"
          onClick={() => {
            setKind("");
            setOpenedAt(state);
          }}
        >
          {hasAnswer ? RECORD_FIX : RECORD_OPEN}
        </Button>
        {state.status === "saved" && <SavedText>{RECORD_SAVED}</SavedText>}
      </div>
    );
  }

  return (
    <form
      action={formAction}
      onReset={keepInputs}
      className="flex flex-col gap-3 rounded bg-gray-50 p-3"
      data-testid="record-form"
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="font-medium">{RECORD_KIND_LABEL}</legend>
        <div className="flex flex-wrap gap-3">
          {ANSWER_BUTTONS.map((b) => (
            <label key={b.kind} className="flex items-center gap-1">
              <input
                type="radio"
                name="kind"
                value={b.kind}
                required
                checked={kind === b.kind}
                onChange={() => setKind(b.kind)}
              />
              {b.label}
            </label>
          ))}
        </div>
      </fieldset>

      {kind !== "" && kind !== "paid" && (
        <Field label={RECORD_REASON_LABEL}>
          <select name="reason" defaultValue="" className={INPUT_CLASS}>
            <option value="">{RECORD_NO_REASON}</option>
            {REASON_CHOICES.map((r) => (
              <option key={r.reason} value={r.reason}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field label={RECORD_NOTE_LABEL}>
        <input
          name="note"
          maxLength={RECORD_NOTE_MAX}
          className={INPUT_CLASS}
        />
        <span className="text-sm text-gray-600">{RECORD_NOTE_HINT}</span>
      </Field>

      {/* 지표 3: 어르신이 먼저 전화·문자로 물으셨는지 (D32) */}
      <label className="flex items-center gap-2">
        <input type="checkbox" name="elder_initiated" />
        {RECORD_INITIATED_LABEL}
      </label>

      {state.status === "error" && <ErrorText small>{state.message}</ErrorText>}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "기록하는 중…" : RECORD_SAVE}
        </Button>
        <Button
          variant="secondary"
          type="button"
          onClick={() => setOpenedAt(null)}
        >
          {RECORD_CLOSE}
        </Button>
      </div>
    </form>
  );
}
