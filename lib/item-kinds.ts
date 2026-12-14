// 항목 종류 (decisions D25, S24). 안부 문장·시점은 항목 이름 글자 대신 이 종류로 나눈다.
// - 종류: PRD 2장 목록과 같은 13가지 + 그 밖. 항목마다 하나. 안부 문장을 고를 때 쓴다.
// - 묶음: 종류에서 저절로 정해진다. 세금 미리 알림처럼 시점·규칙을 정할 때 쓴다.
// 어르신 화면에는 나오지 않는다 (12/14 원칙: 어르신 화면은 늘리지 않음).
// DB의 같은 표(supabase/migrations/…_s24_item_kind.sql의 item_kind_for_name)와 맞춰 둔다.

export const ITEM_GROUPS = {
  home: "집·공과금",
  telecom: "통신",
  insurance: "보험",
  credit: "카드·대출",
  savings: "저축",
  tax: "세금",
  other: "그 밖",
} as const;

export type ItemGroup = keyof typeof ITEM_GROUPS;

// code: DB에 저장하는 값 / label: 발신인 화면에 보이는 이름 / names: 이 종류로 보는 항목 이름
export const ITEM_KINDS = [
  { code: "management_fee", label: "관리비", group: "home", names: ["관리비"] },
  { code: "electricity", label: "전기", group: "home", names: ["전기"] },
  { code: "water", label: "수도", group: "home", names: ["수도"] },
  { code: "gas", label: "가스", group: "home", names: ["가스"] },
  { code: "rent", label: "월세", group: "home", names: ["월세"] },
  { code: "telecom", label: "통신료", group: "telecom", names: ["통신료"] },
  { code: "insurance", label: "보험료", group: "insurance", names: ["보험료", "연납 보험료"] },
  { code: "card", label: "신용카드 대금", group: "credit", names: ["신용카드 대금"] },
  { code: "loan_interest", label: "대출 이자", group: "credit", names: ["대출 이자"] },
  { code: "savings", label: "적금·적립식 투자", group: "savings", names: ["적금·적립식 투자"] },
  { code: "property_tax", label: "재산세", group: "tax", names: ["재산세"] },
  { code: "car_tax", label: "자동차세", group: "tax", names: ["자동차세"] },
  { code: "other", label: "그 밖", group: "other", names: [] },
] as const satisfies readonly {
  code: string;
  label: string;
  group: ItemGroup;
  names: readonly string[];
}[];

export type ItemKind = (typeof ITEM_KINDS)[number]["code"];

export function isItemKind(value: string): value is ItemKind {
  return ITEM_KINDS.some((k) => k.code === value);
}

// 목록에 있는 이름이면 그 종류, 아니면 null ('직접 적기'는 발신인이 고른다)
export function kindForName(name: string): ItemKind | null {
  return ITEM_KINDS.find((k) => (k.names as readonly string[]).includes(name.trim()))?.code ?? null;
}

export function groupOf(kind: string): ItemGroup {
  return ITEM_KINDS.find((k) => k.code === kind)?.group ?? "other";
}

export function kindLabel(kind: string) {
  return ITEM_KINDS.find((k) => k.code === kind)?.label ?? ITEM_GROUPS.other;
}
