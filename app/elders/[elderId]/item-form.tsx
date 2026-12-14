"use client";

import { useActionState, useState } from "react";
import { DAYS_IN_MONTH, ITEM_NAMES } from "@/lib/items";
import { groupOf, ITEM_KINDS, kindForName } from "@/lib/item-kinds";
import type { ItemFormState } from "./item-actions";
import { Button, ErrorText, Field, INPUT_CLASS, SavedText } from "@/components/ui";

type Props = {
  action: (prev: ItemFormState, formData: FormData) => Promise<ItemFormState>;
};

const initialState: ItemFormState = { status: "idle" };
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

export function ItemForm({ action }: Props) {
  const [state, formAction, pending] = useActionState(action, initialState);
  const v = state.status === "error" || state.status === "confirm" ? state.values : {};
  const confirming = state.status === "confirm";
  // 저장하면 입력칸을 비운다
  const formKey = state.status === "saved" ? state.message : "form";

  return (
    <form
      key={formKey}
      action={formAction}
      className="flex flex-col gap-3 rounded border border-gray-300 p-3"
    >
      <FormFields values={v} />
      {confirming && <input type="hidden" name="confirm_duplicate" value="1" />}

      {state.status === "error" && (
        <ErrorText>{state.message}</ErrorText>
      )}
      {state.status === "confirm" && (
        <p role="alert" data-testid="duplicate-confirm" className="font-medium text-amber-800">
          {state.message}
        </p>
      )}
      {state.status === "saved" && (
        <SavedText>{state.message}</SavedText>
      )}

      <Button
        type="submit"
        disabled={pending}
      >
        {pending ? "넣는 중…" : confirming ? "네, 저장할게요" : "항목 넣기"}
      </Button>
    </form>
  );
}

const CUSTOM = "__custom";

function FormFields({ values }: { values: Record<string, string> }) {
  // 항목 이름: PRD 목록에서 고르고, 없으면 '직접 적기'를 골라 글자로 적는다
  const savedName = values.name ?? "";
  const [choice, setChoice] = useState(
    savedName === ""
      ? ""
      : (ITEM_NAMES as readonly string[]).includes(savedName)
        ? savedName
        : CUSTOM,
  );
  const [customName, setCustomName] = useState(
    choice === CUSTOM ? savedName : "",
  );
  const name = choice === CUSTOM ? customName : choice;

  const [repeat, setRepeat] = useState(values.repeat ?? "monthly");
  const [month, setMonth] = useState(Number(values.due_month ?? 7));
  const [day, setDay] = useState(Number(values.due_day ?? 15));
  // 해마다면 그 달에 있는 날까지만 보여 준다
  const lastDay = repeat === "yearly" ? DAYS_IN_MONTH[month - 1] : 31;
  const shownDay = Math.min(day, lastDay);

  // 종류 (D25): 목록 이름이면 저절로, '직접 적기'면 발신인이 고른다
  const [customKind, setCustomKind] = useState(values.kind ?? "");
  const kind = kindForName(name) ?? customKind;

  const [taxChecked, setTaxChecked] = useState(values.is_tax === "on");
  const isTaxName = groupOf(kind) === "tax";

  return (
    <>
      <Field label="항목 이름">
        <select
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          className={INPUT_CLASS}
        >
          <option value="">고르세요</option>
          {ITEM_NAMES.map((itemName) => (
            <option key={itemName} value={itemName}>
              {itemName}
            </option>
          ))}
          <option value={CUSTOM}>직접 적기</option>
        </select>
      </Field>
      {choice === CUSTOM && (
        <>
          <input
            aria-label="항목 이름 직접 적기"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            autoComplete="off"
            placeholder="예: 정수기 렌탈"
            className={INPUT_CLASS}
          />
          {/* 안부 문장을 고를 때 쓴다. 어르신께는 보이지 않는다 */}
          {!kindForName(customName) && (
            <Field label="어느 것과 비슷한가요?">
              <select
                name="kind"
                value={customKind}
                onChange={(e) => setCustomKind(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">고르세요</option>
                {ITEM_KINDS.map((k) => (
                  <option key={k.code} value={k.code}>
                    {k.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </>
      )}
      <input type="hidden" name="name" value={name} />

      <Field label="은행·카드사 이름">
        <input
          name="institution"
          defaultValue={values.institution ?? ""}
          autoComplete="off"
          placeholder="예: 농협"
          className={INPUT_CLASS}
        />
      </Field>

      <fieldset className="flex gap-4">
        <legend className="font-medium">언제 나가나요</legend>
        <label className="flex gap-2">
          <input
            type="radio"
            name="repeat"
            value="monthly"
            checked={repeat === "monthly"}
            onChange={() => setRepeat("monthly")}
          />
          매달
        </label>
        <label className="flex gap-2">
          <input
            type="radio"
            name="repeat"
            value="yearly"
            checked={repeat === "yearly"}
            onChange={() => setRepeat("yearly")}
          />
          해마다
        </label>
      </fieldset>

      <div className="flex items-center gap-2">
        {repeat === "yearly" && (
          <select
            name="due_month"
            aria-label="월"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className={INPUT_CLASS}
          >
            {MONTHS.map((m) => (
              <option key={m} value={m}>
                {m}월
              </option>
            ))}
          </select>
        )}
        <select
          name="due_day"
          aria-label="일"
          value={shownDay}
          onChange={(e) => setDay(Number(e.target.value))}
          className={INPUT_CLASS}
        >
          {DAYS.slice(0, lastDay).map((d) => (
            <option key={d} value={d}>
              {d}일
            </option>
          ))}
        </select>
        {repeat === "monthly" && (
          <span className="text-sm text-gray-600">
            그달에 없는 날(예: 31일)은 그달 마지막 날로 봐요
          </span>
        )}
      </div>

      <label className="flex gap-2">
        {/* 세금 종류(재산세·자동차세)면 저절로 켜지고 끌 수 없다 (서버도 같은 규칙으로 켠다) */}
        <input
          type="checkbox"
          name="is_tax"
          checked={isTaxName || taxChecked}
          onChange={(e) => setTaxChecked(e.target.checked)}
          disabled={isTaxName}
        />
        세금 (나가기 3일 전 미리 알림)
      </label>
    </>
  );
}
