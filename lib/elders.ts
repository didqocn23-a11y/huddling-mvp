// 어르신 입력값의 선택지와 검사. 화면과 서버가 같이 쓴다.

export const CONTACT_TIMES: string[] = [];
for (let minutes = 8 * 60; minutes <= 21 * 60; minutes += 30) {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  CONTACT_TIMES.push(`${h}:${m}`);
}

export const AGE_BANDS = [
  { value: "60-64", label: "60~64세" },
  { value: "65-74", label: "65~74세" },
  { value: "75+", label: "75세 이상" },
] as const;

export const STATUS_LABELS: Record<string, string> = {
  active: "진행 중",
  paused_month: "이번 달 쉼",
  stopped: "멈춤",
};

import { readFormValues } from "./form";

// 어르신 정보 한 줄씩 고치기 (12/15 UX 검토). 한 줄이 DB 칸 몇 개를 고치는지.
export const ELDER_ROWS = {
  call_name: { label: "성함", columns: ["call_name"] },
  phone: { label: "전화번호", columns: ["phone"] },
  contact_time: { label: "연락 편한 시간", columns: ["contact_time"] },
  first_notice_days: { label: "지정인 첫 알림", columns: ["first_notice_days"] },
  notify_on_stop: { label: "멈추면 지정인 알림", columns: ["notify_on_stop"] },
  sender_label: { label: "내 이름", columns: ["sender_label"] },
  // 가족 모드만 보인다: 자녀 화면에서 어르신을 부르는 말 (예: 어머니, D35 2단계)
  family_title: { label: "내 화면에 보일 호칭", columns: ["family_title"] },
  marks: { label: "실험 표시", columns: ["age_band", "lives_alone", "vision_hearing"] },
} as const;

export type ElderRowKey = keyof typeof ELDER_ROWS;

export function isElderRowKey(value: unknown): value is ElderRowKey {
  return typeof value === "string" && Object.hasOwn(ELDER_ROWS, value);
}

// "19:30" → "19시 30분", "19:00" → "19시"
export function contactTimeKo(time: string) {
  const [h, m] = time.slice(0, 5).split(":");
  return m === "00" ? `${Number(h)}시` : `${Number(h)}시 ${Number(m)}분`;
}

export const MAX_NAME_LENGTH = 20;
export const MAX_FAMILY_TITLE = 10; // DB 검사와 같게 (family_mode.sql)

export const PHONE_MESSAGE = "전화번호는 숫자 10~11자리로 넣어 주세요.";

export type ElderInput = {
  call_name: string;
  sender_label: string | null; // 어르신이 발신인을 부르는 이름 (S14)
  family_title: string | null; // 가족 모드: 자녀 화면에서 부르는 말 (D35)
  phone: string;
  contact_time: string;
  first_notice_days: number;
  notify_on_stop: boolean;
  age_band: string | null;
  lives_alone: boolean;
  vision_hearing: boolean;
};

// 등록할 때만 고른다. 고르지 않았으면 null
export function parseRelation(value: string | undefined) {
  return value === "family" ? true : value === "other" ? false : null;
}

export type ElderFormValues = Record<string, string>;

// 화면에는 전화번호 뒤 네 자리만 보여 준다.
export function maskPhone(phone: string) {
  return `···-${phone.slice(-4)}`;
}

// 전화를 걸어야 할 때 컴퓨터 화면에 보이는 번호: 010-1234-5678
export function formatPhone(phone: string) {
  return phone.replace(/^(02|\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
}

// 하이픈·띄어쓰기는 지우고, 그 밖의 글자가 있거나 10~11자리가 아니면 null
export function normalizePhone(raw: string) {
  const digits = raw.replace(/[\s-]/g, "");
  return /^[0-9]{10,11}$/.test(digits) ? digits : null;
}

// 폼 입력을 검사한다. phoneOptional이면 전화번호 칸이 비었을 때 바꾸지 않는다(고치기 화면).
export function parseElderForm(
  formData: FormData,
  { phoneOptional }: { phoneOptional: boolean },
):
  | { ok: true; input: Omit<ElderInput, "phone"> & { phone: string | null } }
  | { ok: false; message: string; values: ElderFormValues } {
  const values: ElderFormValues = readFormValues(formData);

  const callName = (values.call_name ?? "").trim();
  if (callName.length === 0) {
    return { ok: false, message: "성함을 넣어 주세요.", values };
  }
  if (callName.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      message: `성함은 ${MAX_NAME_LENGTH}자까지 넣을 수 있어요.`,
      values,
    };
  }

  const senderLabel = (values.sender_label ?? "").trim();
  if (senderLabel.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      message: `내 이름은 ${MAX_NAME_LENGTH}자까지 넣을 수 있어요.`,
      values,
    };
  }

  const familyTitle = (values.family_title ?? "").trim();
  if (familyTitle.length > MAX_FAMILY_TITLE) {
    return {
      ok: false,
      message: `호칭은 ${MAX_FAMILY_TITLE}자까지 넣을 수 있어요.`,
      values,
    };
  }

  const rawPhone = (values.phone ?? "").trim();
  let phone: string | null = null;
  if (rawPhone.length > 0 || !phoneOptional) {
    phone = normalizePhone(rawPhone);
    if (!phone) {
      return { ok: false, message: PHONE_MESSAGE, values };
    }
  }

  const contactTime = values.contact_time ?? "";
  if (!CONTACT_TIMES.includes(contactTime)) {
    return { ok: false, message: "연락 편한 시간을 골라 주세요.", values };
  }

  const firstNotice = values.first_notice_days === "14" ? 14 : 7;
  const ageBand = AGE_BANDS.some((band) => band.value === values.age_band) ? values.age_band : null;

  return {
    ok: true,
    input: {
      call_name: callName,
      sender_label: senderLabel || null,
      family_title: familyTitle || null,
      phone,
      contact_time: contactTime,
      first_notice_days: firstNotice,
      notify_on_stop: values.notify_on_stop === "yes",
      age_band: ageBand,
      lives_alone: values.lives_alone === "on",
      vision_hearing: values.vision_hearing === "on",
    },
  };
}
