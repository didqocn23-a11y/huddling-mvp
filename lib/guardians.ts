// 지정인 입력값의 선택지와 검사. 화면과 서버가 같이 쓴다.

import { normalizePhone } from "./elders";

export const MAX_GUARDIANS = 2;

export const NEED_SAMPLE_CONSENT =
  "먼저 위 견본을 어르신께 보여 드리고 '어르신이 견본에 동의하심'을 눌러 주세요. 그다음에 지정인을 넣을 수 있어요.";

export const RELATIONS = [
  { value: "spouse", label: "배우자" },
  { value: "sibling", label: "형제" },
  { value: "friend", label: "친구" },
  { value: "child", label: "자녀" },
  { value: "other", label: "그 밖" },
] as const;

export function relationLabel(value: string) {
  return RELATIONS.find((r) => r.value === value)?.label ?? value;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type GuardianFormValues = Record<string, string>;

export type GuardianInput = {
  call_name: string;
  phone: string;
  relation: string;
  consent_date: string | null;
};

// 동의 날짜 칸: 비면 null, 날짜 모양이 아니면 오류
export function parseConsentDate(raw: string | undefined) {
  const value = (raw ?? "").trim();
  if (value === "") return { ok: true as const, date: null };
  if (!DATE_PATTERN.test(value) || Number.isNaN(Date.parse(value))) {
    return { ok: false as const };
  }
  return { ok: true as const, date: value };
}

export function parseGuardianForm(
  formData: FormData,
):
  | { ok: true; input: GuardianInput }
  | { ok: false; message: string; values: GuardianFormValues } {
  const values: GuardianFormValues = {};
  formData.forEach((value, key) => {
    if (typeof value === "string") values[key] = value;
  });

  const callName = (values.call_name ?? "").trim();
  if (callName.length === 0) {
    return { ok: false, message: "지정인 이름을 넣어 주세요.", values };
  }
  if (callName.length > 20) {
    return { ok: false, message: "이름은 20자까지 넣을 수 있어요.", values };
  }

  const phone = normalizePhone((values.phone ?? "").trim());
  if (!phone) {
    return {
      ok: false,
      message: "전화번호는 숫자 10~11자리로 넣어 주세요.",
      values,
    };
  }

  if (!RELATIONS.some((r) => r.value === values.relation)) {
    return { ok: false, message: "관계를 골라 주세요.", values };
  }

  const consent = parseConsentDate(values.consent_date);
  if (!consent.ok) {
    return { ok: false, message: "동의 날짜를 다시 골라 주세요.", values };
  }

  return {
    ok: true,
    input: {
      call_name: callName,
      phone,
      relation: values.relation,
      consent_date: consent.date,
    },
  };
}

// 지정인에게 문자가 갈 수 있는지: 어르신 견본 동의 + 지정인 본인 동의 (decisions D5)
export function canNotify(
  elder: { sample_consent_date: string | null },
  guardian: { consent_date: string | null },
) {
  return Boolean(elder.sample_consent_date && guardian.consent_date);
}
