"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { updateElderRow } from "../actions";
import {
  AGE_BANDS,
  CONTACT_TIMES,
  ELDER_ROWS,
  type ElderRowKey,
} from "@/lib/elders";
import { useAction } from "@/lib/use-action";
import { Button, ErrorText, INPUT_CLASS, SavedText } from "@/components/ui";
import {
  ROW_CANCEL,
  ROW_EDIT,
  ROW_SAVE,
  ROW_SAVING,
  ROW_TELL_ELDER,
} from "@/lib/messages";

// 지금 값 (입력칸에 처음 넣어 둘 값)
export type ElderRowValues = {
  call_name: string;
  sender_label: string;
  family_title: string;
  contact_time: string;
  first_notice_days: number;
  notify_on_stop: boolean;
  age_band: string;
  lives_alone: boolean;
  vision_hearing: boolean;
};

type Props = {
  elderId: string;
  values: ElderRowValues;
  // 줄마다 화면에 보이는 값 (서버가 만든다)
  shown: Record<ElderRowKey, ReactNode>;
  // 상태 줄은 고치기 대신 [다시 시작]만 있다 (서버에서 만든 칸)
  statusCell: ReactNode;
  // 지정인이 0명이면 지정인 두 줄을 숨긴다 (D35 1단계, 12/23 UX 검토)
  hasGuardian: boolean;
  // 가족 모드면 '내가 부르는 말' 줄을 보인다 (D35 2단계)
  family: boolean;
};

const GUARDIAN_ROWS: ElderRowKey[] = ["first_notice_days", "notify_on_stop"];

const TOP_ROWS: ElderRowKey[] = [
  "call_name",
  "phone",
  "contact_time",
  "first_notice_days",
  "notify_on_stop",
  "sender_label",
  "family_title",
];

// 어르신 정보 요약. 고칠 수 있는 줄마다 오른쪽에 [고치기] — 누른 줄만 그 자리에서 고친다.
// 한 번에 한 줄만 열린다 (12/15 UX 검토, 가이드라인 3-1·3-3).
export function ElderRows({
  elderId,
  values,
  shown,
  statusCell,
  hasGuardian,
  family,
}: Props) {
  const [open, setOpen] = useState<ElderRowKey | null>(null);
  const [notice, setNotice] = useState<{
    row: ElderRowKey;
    text: string;
    tellElder: boolean;
  } | null>(null);

  function row(key: ElderRowKey) {
    const label = ELDER_ROWS[key].label;
    return (
      <div key={key} className="contents">
        <dt className="py-1 text-gray-600">{label}</dt>
        {open === key ? (
          <dd className="py-1">
            <RowEditor
              elderId={elderId}
              row={key}
              values={values}
              family={family}
              onCancel={() => setOpen(null)}
              onSaved={(text, tellElder) => {
                setOpen(null);
                setNotice({ row: key, text, tellElder });
              }}
            />
          </dd>
        ) : (
          <dd className="flex items-center justify-between gap-2 py-1">
            <span>{shown[key]}</span>
            <Button
              variant="secondary"
              type="button"
              aria-label={`${label} ${ROW_EDIT}`}
              onClick={() => {
                setOpen(key);
                setNotice(null);
              }}
            >
              {ROW_EDIT}
            </Button>
          </dd>
        )}
        {notice?.row === key && (
          <dd className="col-span-2 pb-1">
            <SavedText>{notice.text}</SavedText>
            {notice.tellElder && (
              <p className="text-sm text-gray-600">{ROW_TELL_ELDER}</p>
            )}
          </dd>
        )}
      </div>
    );
  }

  return (
    <dl
      data-testid="elder-summary"
      className="grid grid-cols-[8rem_1fr] items-center gap-x-3 rounded border border-gray-300 p-3"
    >
      {TOP_ROWS.filter(
        (key) =>
          (hasGuardian || !GUARDIAN_ROWS.includes(key)) &&
          (family || key !== "family_title"),
      ).map(row)}
      <dt className="py-1 text-gray-600">상태</dt>
      <dd className="py-1">{statusCell}</dd>
      {/* 실험 표시는 가족에게 필요 없다 (D40) */}
      {!family && row("marks")}
    </dl>
  );
}

function RowEditor({
  elderId,
  row,
  values,
  family,
  onCancel,
  onSaved,
}: {
  elderId: string;
  row: ElderRowKey;
  values: ElderRowValues;
  family: boolean;
  onCancel: () => void;
  onSaved: (text: string, tellElder: boolean) => void;
}) {
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const result = await run(() => updateElderRow(elderId, row, formData));
    if (result.status === "saved") onSaved(result.message, result.tellElder);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <RowInput row={row} values={values} family={family} />
      {error && <ErrorText small>{error}</ErrorText>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? ROW_SAVING : ROW_SAVE}
        </Button>
        <Button
          variant="secondary"
          type="button"
          onClick={onCancel}
          disabled={busy}
        >
          {ROW_CANCEL}
        </Button>
      </div>
    </form>
  );
}

function RowInput({
  row,
  values,
  family,
}: {
  row: ElderRowKey;
  values: ElderRowValues;
  family: boolean;
}) {
  const label = ELDER_ROWS[row].label;
  switch (row) {
    case "call_name":
    case "sender_label":
    case "family_title":
      return (
        <input
          name={row}
          aria-label={label}
          defaultValue={values[row]}
          placeholder={
            row === "call_name"
              ? "예: 김순자"
              : row === "sender_label"
                ? // 가족 모드: 어르신 화면에 "수진이에게"로 나오니 성 없이 (12/23 UX 검토)
                  family
                  ? "예: 수진 (성 없이)"
                  : "예: 이손수"
                : "예: 어머니, 엄마"
          }
          className={INPUT_CLASS}
          autoFocus
        />
      );
    case "phone":
      return (
        <input
          name="phone"
          aria-label={label}
          type="tel"
          inputMode="numeric"
          placeholder="01012345678"
          className={INPUT_CLASS}
          autoFocus
        />
      );
    case "contact_time":
      return (
        <select
          name="contact_time"
          aria-label={label}
          defaultValue={values.contact_time}
          className={INPUT_CLASS}
        >
          {CONTACT_TIMES.map((time) => (
            <option key={time} value={time}>
              {time}
            </option>
          ))}
        </select>
      );
    case "first_notice_days":
      return (
        <fieldset className="flex gap-4">
          <legend className="sr-only">{label}</legend>
          <label className="flex gap-2">
            <input
              type="radio"
              name="first_notice_days"
              value="7"
              defaultChecked={values.first_notice_days !== 14}
            />
            1주
          </label>
          <label className="flex gap-2">
            <input
              type="radio"
              name="first_notice_days"
              value="14"
              defaultChecked={values.first_notice_days === 14}
            />
            2주
          </label>
        </fieldset>
      );
    case "notify_on_stop":
      return (
        <fieldset className="flex gap-4">
          <legend className="sr-only">{label}</legend>
          <label className="flex gap-2">
            <input
              type="radio"
              name="notify_on_stop"
              value="yes"
              defaultChecked={values.notify_on_stop}
            />
            예
          </label>
          <label className="flex gap-2">
            <input
              type="radio"
              name="notify_on_stop"
              value="no"
              defaultChecked={!values.notify_on_stop}
            />
            아니요
          </label>
        </fieldset>
      );
    case "marks":
      return (
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">{label}</legend>
          <select
            name="age_band"
            aria-label="나이대"
            defaultValue={values.age_band}
            className={INPUT_CLASS}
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
              defaultChecked={values.lives_alone}
            />
            혼자 사심
          </label>
          <label className="flex gap-2">
            <input
              type="checkbox"
              name="vision_hearing"
              defaultChecked={values.vision_hearing}
            />
            눈·귀가 불편하심
          </label>
        </fieldset>
      );
  }
}
