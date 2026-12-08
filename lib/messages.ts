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
