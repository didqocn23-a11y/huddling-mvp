"use client";

import { useActionState, useState } from "react";
import { ITEM_NAMES, TAX_ITEM_NAMES } from "@/lib/items";
import type { ItemFormState } from "./item-actions";

type Props = {
  action: (prev: ItemFormState, formData: FormData) => Promise<ItemFormState>;
};

const initialState: ItemFormState = { status: "idle" };
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

export function ItemForm({ action }: Props) {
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
      <FormFields values={v} />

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
        {pending ? "넣는 중…" : "항목 넣기"}
      </button>
    </form>
  );
}

function FormFields({ values }: { values: Record<string, string> }) {
  const [name, setName] = useState(values.name ?? "");
  const [repeat, setRepeat] = useState(values.repeat ?? "monthly");
  const [taxChecked, setTaxChecked] = useState(values.is_tax === "on");
  const isTaxName = TAX_ITEM_NAMES.includes(name.trim());

  return (
    <>
      <label className="flex flex-col gap-1">
        <span className="font-medium">항목 이름 (고르거나 직접 적기)</span>
        <input
          name="name"
          list="item-names"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="예: 관리비"
          className="rounded border border-gray-400 px-3 py-2"
        />
        <datalist id="item-names">
          {ITEM_NAMES.map((itemName) => (
            <option key={itemName} value={itemName} />
          ))}
        </datalist>
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-medium">은행·카드사 이름</span>
        <input
          name="institution"
          defaultValue={values.institution ?? ""}
          placeholder="예: 농협"
          className="rounded border border-gray-400 px-3 py-2"
        />
      </label>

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
            defaultValue={values.due_month ?? "7"}
            className="rounded border border-gray-400 px-3 py-2"
          >
            {MONTHS.map((month) => (
              <option key={month} value={month}>
                {month}월
              </option>
            ))}
          </select>
        )}
        <select
          name="due_day"
          aria-label="일"
          defaultValue={values.due_day ?? "15"}
          className="rounded border border-gray-400 px-3 py-2"
        >
          {DAYS.map((day) => (
            <option key={day} value={day}>
              {day}일
            </option>
          ))}
        </select>
      </div>

      <label className="flex gap-2">
        {/* 재산세·자동차세면 저절로 켜지고 끌 수 없다 (서버도 같은 규칙으로 켠다) */}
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
