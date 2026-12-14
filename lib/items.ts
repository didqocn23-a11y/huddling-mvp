// 꼬박꼬박 나가는 돈(항목)의 선택지와 검사. 화면과 서버가 같이 쓴다.

import { readFormValues } from "./form";
import { groupOf, isItemKind, kindForName, type ItemKind } from "./item-kinds";

// PRD 2장 목록
export const ITEM_NAMES = [
  "관리비",
  "전기",
  "수도",
  "가스",
  "통신료",
  "월세",
  "보험료",
  "신용카드 대금",
  "대출 이자",
  "적금·적립식 투자",
  "재산세",
  "자동차세",
  "연납 보험료",
] as const;

export const MAX_TEXT_LENGTH = 20;

// 해마다 항목에서 달마다 고를 수 있는 마지막 날 (2월 29일은 받고, 평년엔 2월 마지막 날로 본다)
export const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export type ItemFormValues = Record<string, string>;

export type ItemInput = {
  name: string;
  institution: string;
  repeat: "monthly" | "yearly";
  due_day: number;
  due_month: number | null;
  kind: ItemKind;
  is_tax: boolean;
};

export function formatDue(item: {
  repeat: string;
  due_day: number;
  due_month: number | null;
}) {
  return item.repeat === "yearly"
    ? `해마다 ${item.due_month}월 ${item.due_day}일`
    : `매달 ${item.due_day}일`;
}

export function parseItemForm(
  formData: FormData,
):
  | { ok: true; input: ItemInput }
  | { ok: false; message: string; values: ItemFormValues } {
  const values: ItemFormValues = readFormValues(formData);

  const name = (values.name ?? "").trim();
  if (name.length === 0) {
    return { ok: false, message: "항목 이름을 넣어 주세요.", values };
  }
  if (name.length > MAX_TEXT_LENGTH) {
    return {
      ok: false,
      message: `항목 이름은 ${MAX_TEXT_LENGTH}자까지 넣을 수 있어요.`,
      values,
    };
  }

  const institution = (values.institution ?? "").trim();
  if (institution.length === 0) {
    return {
      ok: false,
      message: "은행·카드사 이름을 넣어 주세요. 문자에 \"○○에서\"로 들어가요.",
      values,
    };
  }
  if (institution.length > MAX_TEXT_LENGTH) {
    return {
      ok: false,
      message: `은행·카드사 이름은 ${MAX_TEXT_LENGTH}자까지 넣을 수 있어요.`,
      values,
    };
  }

  // 목록에 있는 이름이면 종류가 저절로 정해지고, '직접 적기'면 발신인이 고른 종류 (D25)
  const kind = kindForName(name) ?? (isItemKind(values.kind ?? "") ? (values.kind as ItemKind) : null);
  if (!kind) {
    return { ok: false, message: "이 항목이 어느 것과 비슷한지 골라 주세요.", values };
  }

  const repeat = values.repeat === "yearly" ? "yearly" : "monthly";
  const day = Number(values.due_day);
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    return { ok: false, message: "나가는 날을 골라 주세요.", values };
  }

  let month: number | null = null;
  if (repeat === "yearly") {
    month = Number(values.due_month);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return { ok: false, message: "해마다 나가는 달을 골라 주세요.", values };
    }
    if (day > DAYS_IN_MONTH[month - 1]) {
      return {
        ok: false,
        message: `${month}월 ${day}일은 없는 날이에요.`,
        values,
      };
    }
  }

  return {
    ok: true,
    input: {
      name,
      institution,
      repeat,
      due_day: day,
      due_month: month,
      kind,
      // 세금 종류(재산세·자동차세)면 저절로 켜진다
      is_tax: values.is_tax === "on" || groupOf(kind) === "tax",
    },
  };
}
