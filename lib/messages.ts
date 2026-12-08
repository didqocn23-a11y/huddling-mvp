// 문자 문안은 모두 이 파일에서 만든다 (decisions D14, PRD 3장 틀).
// 지정인 문안에는 금액·잔액·계좌 칸이 없다 (지킬 것 1).

import { formatMonthDay } from "./dates";

type GuardianNoticeInput = {
  elderName: string; // 부르는 이름 (김순자 → "김순자님")
  d0: string; // 나가기로 한 날 (YYYY-MM-DD)
  institution: string; // 은행·카드사 이름
  itemName: string; // 항목 이름
  hideItemName: boolean; // 어르신이 항목 이름을 빼 달라고 하셨는지
  days: number; // 나가기로 한 날부터 센 날수 (7, 14 …)
};

// "12/15 농협 관리비 자동이체 출금" / 항목 이름을 빼면 "12/15 농협 자동이체 출금"
// 무엇이 확인되지 않았는지 정확히 말한다 (은행 안내에서 쓰는 '자동이체 출금')
export function paymentLabel(
  input: Pick<GuardianNoticeInput, "d0" | "institution" | "itemName" | "hideItemName">,
) {
  const date = formatMonthDay(input.d0);
  return input.hideItemName
    ? `${date} ${input.institution} 자동이체 출금`
    : `${date} ${input.institution} ${input.itemName} 자동이체 출금`;
}

// [미납 확인] 지정인 1차·2차 (PRD 3장 지정인 문자 표 첫 줄)
export function guardianUnpaidNotice(input: GuardianNoticeInput) {
  return [
    `<${input.elderName}님 통장안부>`,
    `${input.elderName}님이 챙겨 달라고 해 두신 ${paymentLabel(input)}이 ${input.days}일째 확인되지 않았어요.`,
    "오늘 안부 전화 한번 부탁드려요.",
  ].join("\n");
}

// ---------- 어르신께 가는 세 줄 문자 (PRD 3장, 12/7 확정) ----------

// 받침이 있으면 첫째, 없으면 둘째 (관리비가 / 정수기 렌탈이)
export function josa(word: string, withFinal: string, withoutFinal: string) {
  const last = word.trim().charCodeAt(word.trim().length - 1);
  if (last < 0xac00 || last > 0xd7a3) return withoutFinal;
  return (last - 0xac00) % 28 === 0 ? withoutFinal : withFinal;
}

type AskItem = { name: string; institution: string; d0: string };

// [2] 날짜·은행·항목을 콕 집는다. 카드는 PRD 문장대로.
export function askLine(item: AskItem) {
  const date = formatMonthDay(item.d0);
  if (item.name === "신용카드 대금") {
    return `어제(${date}) 신용카드 대금이 잘 인출되었나요?`;
  }
  return `어제(${date}) ${item.institution}에서 ${item.name}${josa(item.name, "이", "가")} 잘 나갔나요?`;
}

export const ANSWER_LINE = "\"응\"이나 \"아니\" 한마디만 보내 주세요.";

// 다음 날 묻는 문자: [1] 안부 / [2] 항목마다 한 줄 / [3] 답하는 법
export function elderAskBody(greeting: string, items: AskItem[]) {
  return [greeting, ...items.map(askLine), ANSWER_LINE].join("\n");
}

type GreetingLine = { id: string; item_name: string | null; text: string };

// 연납 보험료는 보험료 예시를 같이 쓴다
function greetingKey(itemName: string) {
  return itemName === "연납 보험료" ? "보험료" : itemName;
}

// [1] 안부 한 줄 고르기: 항목에 맞는 예시를 먼저, 바로 전에 보낸 문장(avoidId)과는 겹치지 않게.
// 날짜와 어르신마다 돌려 쓴다 (seed).
export function pickGreeting(
  lines: GreetingLine[],
  itemName: string,
  seed: number,
  avoidId: string | null,
) {
  if (lines.length === 0) return null;
  const matched = lines.filter((l) => l.item_name === greetingKey(itemName));
  let pool = matched.filter((l) => l.id !== avoidId);
  if (pool.length === 0) pool = lines.filter((l) => l.id !== avoidId);
  if (pool.length === 0) pool = lines;
  return pool[Math.abs(seed) % pool.length];
}

// ---------- 금지어·링크 검사 (지킬 것 2, decisions D14) ----------

// PRD 7장 금지어 목록. 판정처럼 들리는 말이 더 있으면 여기에 더한다.
export const FORBIDDEN_WORDS = [
  "치매",
  "인지",
  "이상 감지",
  "이상해요",
  "이상하다",
  "의심",
  "누락",
  "위험",
  "경고",
  "깜빡",
  "걱정돼서",
];

const LINK_PATTERN = /(https?:\/\/|www\.)/i;

// 문안에 들어 있는 금지어와 링크를 돌려준다. 비어 있으면 보내도 된다.
export function findForbidden(text: string) {
  const found = FORBIDDEN_WORDS.filter((word) => text.includes(word));
  if (LINK_PATTERN.test(text)) found.push("링크");
  return found;
}
