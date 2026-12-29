// 화면 문구·알림 글·지정인 문자 문안은 모두 이 파일에서 만든다 (decisions D14, PRD 3장 틀).

// 여러 화면이 같이 쓰는 짧은 오류 안내
export const ELDER_NOT_VISIBLE = "볼 수 없는 어르신이에요.";
export const SAVE_FAILED = "저장하지 못했어요.";
export const PRESS_AGAIN = "다시 눌러 주세요.";
// 누르는 사이 인터넷이 끊겨 서버에 닿지 못했을 때 (12/15 검수)
export const CONNECTION_LOST = "연결이 잠시 끊겼어요. 다시 눌러 주세요.";
// 화면을 열어 둔 사이 발신인 로그인이 풀렸을 때. 이 문장 옆에는 늘 [로그인하기]가 붙는다 (components/ui.tsx)
export const LOGIN_AGAIN = "로그인이 풀렸어요. 다시 로그인해 주세요.";
export const LOGIN_BUTTON = "로그인하기";
// 로그인: 메일로 받은 숫자를 넣는다 (D40). 링크는 다른 브라우저에서 열면 실패해서.
export const LOGIN_INTRO = "이메일을 넣으면 로그인할 숫자를 메일로 보내 드려요.";
export const LOGIN_SEND = "메일로 숫자 받기";
export const loginSent = (email: string) => `${email} 주소로 메일을 보냈어요. 안 보이면 스팸함도 봐 주세요.`;
export const LOGIN_CODE_LABEL = "메일에 적힌 숫자를 넣어 주세요";
export const LOGIN_CHECKING = "확인하는 중…";
export const LOGIN_RESEND = "메일 다시 받기";
export const LOGIN_RESENT = "메일을 다시 보냈어요. 새 메일의 숫자를 넣어 주세요.";
export const LOGIN_OTHER_EMAIL = "다른 이메일 넣기";
export const LOGIN_CODE_DIGITS = "메일에 적힌 숫자를 모두 넣어 주세요.";
export const LOGIN_CODE_WRONG =
  "숫자가 맞지 않거나 시간이 지났어요. 다시 넣거나 메일을 다시 받아 주세요.";
export const LOGIN_CODE_FAILED = "로그인하지 못했어요. 잠시 뒤에 다시 눌러 주세요.";
export const LOGIN_LINK_FAILED =
  "링크로 로그인하지 못했어요. 이메일을 다시 넣고 메일에 적힌 숫자로 로그인해 주세요.";
// 예상하지 못한 오류로 화면을 못 그렸을 때 (app/error.tsx, app/global-error.tsx)
export const SCREEN_FAILED = "화면을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.";
export const SCREEN_RELOAD = "다시 불러오기";
// 지정인 문안에는 금액·잔액·계좌 칸이 없다 (지킬 것 1).

import { formatKoreanMonthDay } from "./dates";
import { addDays } from "./schedule";

type GuardianNoticeInput = {
  elderName: string; // 부르는 이름 (김순자 → "김순자님")
  d0: string; // 나가기로 한 날 (YYYY-MM-DD)
  institution: string; // 은행·카드사 이름
  itemName: string; // 항목 이름
  hideItemName: boolean; // 어르신이 항목 이름을 빼 달라고 하셨는지
  days: number; // 나가기로 한 날부터 센 날수 (7, 14 …)
};

// "12월 15일 농협 관리비 자동이체 출금" / 항목 이름을 빼면 "12월 15일 농협 자동이체 출금"
// 날짜는 달까지 (가이드라인 2-9, 12/15)
// 무엇이 확인되지 않았는지 정확히 말한다 (은행 안내에서 쓰는 '자동이체 출금')
export function paymentLabel(
  input: Pick<
    GuardianNoticeInput,
    "d0" | "institution" | "itemName" | "hideItemName"
  >,
) {
  const date = formatKoreanMonthDay(input.d0);
  return input.hideItemName
    ? `${date} ${input.institution} 자동이체 출금`
    : `${date} ${input.institution} ${input.itemName} 자동이체 출금`;
}

// 지정인 문자는 습니다체와 해요체를 섞는다: 알리는 문장은 '습니다', 부탁은 '해요' (12/15 사용자·UX 검토).
// 처음 받는 분께 사실은 무게 있게, 부탁은 부드럽게.
const GUARDIAN_ASK = "오늘 안부 전화 한번 부탁드려요.";
// 도와주세요는 급한 정도가 다르다 (12/24 UX 검토). 발신인이 늦게 보낼 수 있어 '지금' 대신
const GUARDIAN_HELP_ASK = "되도록 빨리 전화 한번 부탁드려요.";
const GUARDIAN_ASK_URGENT = "오늘 꼭 전화 한번 부탁드려요.";
// 지정인 문자는 '님'을 붙여 쓴다 (화면은 띄어 씀). 지정인은 문자만 받아 섞여 보이지 않는다 (12/24 사용자 결정)
const guardianHeader = (elderName: string) => `<${elderName}님 통장안부>`;

// [미납 확인] 지정인 1차·2차 (PRD 3장 지정인 문자 표 첫 줄)
// S18 답 없음 (12/23 UX 검토). 어르신이 주어면 탓하는 말처럼 들려서 "답이 오지 않았습니다".
// 날수는 처음 여쭌 날부터. 돈·항목·날짜·은행은 넣지 않는다.
// partial: 다른 물음에는 답하셨으면 "답이 오지 않았습니다"가 사실이 아니라서 문장을 바꾼다 (12/28)
export function guardianNoReplyNotice(
  elderName: string,
  days: number,
  partial = false,
) {
  return [
    guardianHeader(elderName),
    partial
      ? `${elderName}님께 보낸 안부 알림 가운데 ${days}일째 답이 오지 않은 것이 있습니다.`
      : `${elderName}님께 보낸 안부 알림에 ${days}일째 답이 오지 않았습니다.`,
    GUARDIAN_ASK,
  ].join("\n");
}

// 25·45일째는 "급해요." + "오늘 꼭 전화 한번 부탁드려요." (PRD 3장 표, S19)
export function guardianUnpaidNotice(
  input: GuardianNoticeInput & { urgent?: boolean },
) {
  return [
    guardianHeader(input.elderName),
    `${input.urgent ? "급해요. " : ""}${input.elderName}님이 챙겨 달라고 해 두신 ${paymentLabel(input)}이 ${input.days}일째 확인되지 않았습니다.`,
    input.urgent ? GUARDIAN_ASK_URGENT : GUARDIAN_ASK,
  ].join("\n");
}

// ---------- 어르신께 가는 세 줄 문자 (PRD 3장, 12/7 확정) ----------

// 받침이 있으면 첫째, 없으면 둘째 (관리비가 / 정수기 렌탈이)
export function josa(word: string, withFinal: string, withoutFinal: string) {
  const last = word.trim().charCodeAt(word.trim().length - 1);
  if (last < 0xac00 || last > 0xd7a3) return withoutFinal;
  return (last - 0xac00) % 28 === 0 ? withoutFinal : withFinal;
}

// 로/으로: 받침이 없거나 ㄹ이면 '로' (이손수로 / 이철로 / 19시 30분으로). 숫자는 읽는 소리로.
export function josaRo(word: string) {
  const text = word.trim();
  const last = text.charCodeAt(text.length - 1);
  if (last >= 0xac00 && last <= 0xd7a3) {
    const final = (last - 0xac00) % 28;
    return final === 0 || final === 8 ? "로" : "으로";
  }
  return "036".includes(text.slice(-1)) ? "으로" : "로"; // 영·삼·육
}

// ---------- 발신인 어르신 정보: 줄마다 고치기 (12/15 UX 검토) ----------

export const ROW_EDIT = "수정";
export const ROW_SAVE = "저장";
export const ROW_SAVING = "저장하는 중…";
export const ROW_CANCEL = "취소";
export const ROW_SAVE_FAILED =
  "수정하지 못했어요. 잠시 뒤에 다시 시도해 주세요.";
// 이름을 바꾸면 어르신 화면도 바뀐다 (가이드라인 2-6-1: 화면이 바뀌면 발신인이 말씀드린다)
export const ROW_TELL_ELDER =
  "어르신 화면도 바로 바뀌어요. 어르신께 한 번 말씀드려 주세요.";

// "내 이름을 '이박수'로 바꿨어요." / 값을 다시 읽어 줄 수 없으면 "실험 표시를 바꿨어요."
export function rowSavedText(label: string, shown: string | null) {
  const subject = `${label}${josa(label, "을", "를")}`;
  if (shown === null) return `${subject} 바꿨어요.`;
  if (shown === "") return `${subject} 지웠어요.`;
  return `${subject} '${shown}'${josaRo(shown)} 바꿨어요.`;
}

type AskItem = { name: string; institution: string; d0: string; kind: string };

// [2] 날짜·은행·항목을 콕 집는다. 카드도 다른 항목과 같은 말 '잘 나갔나요?'로 (12/22 한국어 검수, 2-9).
// 문자는 D+1에 나가므로 "어제(12월 15일)". 어르신 화면을 며칠 뒤에 여시면 그날(today)을 넘겨 "12월 15일에"로 바꾼다.
export function askLine(item: AskItem, today?: string) {
  const date = formatKoreanMonthDay(item.d0);
  const when =
    today && addDays(item.d0, 1) !== today ? `${date}에` : `어제(${date})`;
  if (item.kind === "card") {
    return `${when} ${item.name}${josa(item.name, "이", "가")} 잘 나갔나요?`;
  }
  return `${when} ${item.institution}에서 ${item.name}${josa(item.name, "이", "가")} 잘 나갔나요?`;
}

// [3] 답하는 법. 웹앱에서는 버튼으로 답하신다 (12/14 사용자 결정, S12)
export const ANSWER_LINE = "아래 버튼을 눌러 알려 주세요.";

// 다음 날 묻는 문자: [1] 안부 / [2] 항목마다 한 줄 / [3] 답하는 법
// sendDate: 보내는 날. D+1이면 "어제(12/15)", 다시 묻기(D+3)면 "12/15에"
export function elderAskBody(
  greeting: string,
  items: AskItem[],
  sendDate?: string,
) {
  return [
    greeting,
    ...items.map((item) => askLine(item, sendDate)),
    ANSWER_LINE,
  ].join("\n");
}

// 휴대폰 알림 글 (D38, D31을 바꿈): 안부 한 줄 + "편지가 왔어요." 잠긴 화면을 옆 사람이 봐도 괜찮게
// 돈·은행 이름과 몇 가지인지는 넣지 않는다. 무엇을 여쭙는지는 편지를 열면 보인다.
export const PUSH_LETTER = "편지가 왔어요.";
// privateWords: 그날 여쭙는 돈과 은행 이름. 안부 문장이 없거나 고쳐져 첫 줄에 이름이 있으면 그 줄을 뺀다.
export function elderPushBody(messageBody: string, privateWords: string[]) {
  const first = messageBody.split("\n")[0].trim();
  const safe = !privateWords.some((w) => w.trim() && first.includes(w.trim()));
  return [safe ? first : "", PUSH_LETTER].filter(Boolean).join("\n");
}

type GreetingLine = { id: string; item_kind: string | null; text: string };

// [1] 안부 한 줄 고르기: 항목 종류에 맞는 예시를 먼저, 바로 전에 보낸 문장(avoidId)과는 겹치지 않게.
// 날짜와 어르신마다 돌려 쓴다 (seed). 종류가 같으면 이름이 달라도 같은 예시를 쓴다 (D25).
export function pickGreeting(
  lines: GreetingLine[],
  itemKind: string,
  seed: number,
  avoidId: string | null,
) {
  if (lines.length === 0) return null;
  const matched = lines.filter((l) => l.item_kind === itemKind);
  let pool = matched.filter((l) => l.id !== avoidId);
  if (pool.length === 0) pool = lines.filter((l) => l.id !== avoidId);
  if (pool.length === 0) pool = lines;
  return pool[Math.abs(seed) % pool.length];
}

// ---------- 어르신 답 (S12, decisions D9·D21) ----------

// 어르신 화면 답 버튼 (항목마다)
// ── 어르신 화면 /a 의 문장 (12/15 정리: 화면 파일에 흩어져 있던 것을 여기로, D26) ──
export const ELDER_HELPER = "함께 챙겨 드리는 분께 말씀해 주세요.";
export const ELDER_LOADING = "불러오는 중…";
export const elderHello = (callName: string) => `${callName} 님, 안녕하세요.`;
export const elderConnected = (callName: string) =>
  `${callName} 님, 연결됐어요.`;
export const ELDER_NOT_CONNECTED = "이 휴대폰이 연결되어 있지 않아요.";
export const ELDER_PRESS_LATER = "잠시 뒤에 다시 눌러 주세요.";

// 연결 코드 넣기
export const CONNECT_LABEL = "연결 코드 6자리를 넣어 주세요.";
export const CONNECT_BUTTON = "연결하기";
// 발신인 어르신 상세: 휴대폰이 연결된 뒤에는 코드 안내를 접어 둔다 (12/23 UX 검토)
// 가족은 연결하면 "같이 봐요"부터 나온다 (D35·D40)
export const CONNECT_AFTER_FAMILY =
  "연결되면 그분이 '네, 괜찮아요'를 누르신 뒤, '알림 받기'를 함께 눌러 허용해 주세요.";
export const CONNECT_AFTER =
  "연결되면 어르신 화면의 '알림 받기'를 눌러 허용해 주세요.";
export const CONNECT_ADD_HOME = "크롬 메뉴(⋮)에서 '홈 화면에 추가'도 해 주세요.";
// 아이폰은 홈 화면에 추가한 앱에서만 알림이 오고, 사파리에서 넣은 코드는 그 앱에 이어지지 않는다 [가정: 실제 아이폰 확인 전]
export const CONNECT_IPHONE =
  "아이폰은 사파리에서 '홈 화면에 추가'부터 하고, 새로 생긴 아이콘으로 열어 코드를 넣어 주세요.";
export const CONNECT_ANOTHER = "다른 휴대폰 연결하기 ▾";
// 지정인이 0명이면 지정인 칸을 접는다 (D35 1단계, 12/23 UX 검토)
export const GUARDIAN_NONE_NOTE =
  "지정인이 없으면, 확인이 안 될 때 '지금 할 일'에 전화할 일이 떠요.";
export const GUARDIAN_ADD_FOLD = "지정인 넣기 ▾";
export const CONNECT_SENDING = "연결하는 중…";
export const CONNECT_WHO_GIVES =
  "6자리 숫자는 가족이나 복지관 담당자처럼 통장안부를 함께 챙겨 드리는 분이 알려 드려요.";
export const CONNECT_ERRORS: Record<string, string> = {
  digits: "숫자 6자리를 넣어 주세요.",
  wrong: "코드가 맞지 않아요. 다시 넣어 주세요.",
  expired: "코드 시간이 지났어요. 새 코드를 받아 주세요.",
  busy: "잠시 뒤에 다시 넣어 주세요.",
  failed: "연결하지 못했어요. 잠시 뒤에 다시 해 주세요.",
};

// 알림 받기
export const PUSH_BUTTON = "알림 받기";
export const PUSH_WORKING = "알림을 켜는 중…";
export const PUSH_ON = "알림을 받을 수 있어요";
export const PUSH_DENIED = "알림이 꺼져 있어요.";
export const PUSH_UNSUPPORTED = "이 화면에서는 알림을 켤 수 없어요.";
// 꺼졌을 때 어르신께 일을 넘기지 않는다: 앱이 이미 발신인에게 알린다 (G7, 2-8, 12/23 UX 검토)
export const PUSH_OFF_TOLD = "함께 챙겨 드리는 분께 저희가 알려 드릴게요.";
export const PUSH_FAILED = "알림을 켜지 못했어요. 잠시 뒤에 다시 눌러 주세요.";
export const PUSH_HOW =
  "누르신 다음 '허용'을 눌러 주세요. 돈이 잘 나갔는지 여쭤볼 때 알림이 와요.";

// 답을 보냈는데 DB가 받지 않았을 때
export const ANSWER_REFUSED: Record<string, string> = {
  not_connected: `연결이 끊겼어요. ${ELDER_HELPER}`,
  not_found: "이 물음은 지금 답할 수 없어요.",
  already: "이미 답해 주셨어요. 고마워요.",
};

export const ANSWER_BUTTONS = [
  { kind: "paid", label: "나갔어요" },
  { kind: "unpaid", label: "안 나갔어요" },
  { kind: "unknown", label: "모르겠어요" },
] as const;

export type AnswerKind = (typeof ANSWER_BUTTONS)[number]["kind"];

// '아직 안 냈어요'·'모르겠어요' 다음에 고르는 이유 (건너뛸 수 있음)
export const REASON_BUTTONS = [
  { reason: "balance", label: "통장에 돈이 모자랐어요" },
  { reason: "card_changed", label: "카드가 바뀌었어요" },
  { reason: "busy", label: "바빴어요" },
  { reason: "forgot", label: "미처 못 챙겼어요" },
  { reason: "other", label: "다른 까닭" },
] as const;

export type ReasonCode = (typeof REASON_BUTTONS)[number]["reason"];
// 화면에 보이는 까닭 버튼. '바빴어요'·'미처 못 챙겼어요'는 뺀다 (12/24 UX 검토·사용자 "어"):
// 자동이체에는 맞지 않고, '못 챙겼어요'는 자책·기억 문제로 읽힌다.
// 코드는 REASON_BUTTONS에 남겨 둔다 — 전에 고른 기록의 이름을 그대로 보여 주려고.
const HIDDEN_REASONS: readonly ReasonCode[] = ["busy", "forgot"];
export const REASON_CHOICES = REASON_BUTTONS.filter(
  (r) => !HIDDEN_REASONS.includes(r.reason),
);

export const ANSWER_SENDING = "알려 드리는 중…";

// "12월 24일에 다시 여쭤볼게요" (S19: 3일째 → 14일째 → 마지막 날 중 가장 가까운 날, 날짜는 달까지 2-9)
function askAgainWhen(askAgainDate: string | null) {
  return askAgainDate ? `${formatKoreanMonthDay(askAgainDate)}에` : "며칠 뒤에";
}

// 물음이 여럿이면 한 번에 하나씩 (B 묶음): "여쭤볼 것 3가지 중 첫 번째" (12/24 UX 검토: 소리 내 읽기 쉽게)
const ORDINALS = [
  "첫 번째",
  "두 번째",
  "세 번째",
  "네 번째",
  "다섯 번째",
  "여섯 번째",
  "일곱 번째",
  "여덟 번째",
  "아홉 번째",
  "열 번째",
];

// '잘못 눌렀어요' 되돌리기 (가이드라인 2-4, G1)
export const UNDO_BUTTON = "잘못 눌렀어요";
// 이미 전해져서 되돌릴 수 없을 때: 그다음 일만 알려 드린다 (12/22 한국어 검수.
// '도와주세요'는 급할 때만 누르시게 했으니 여기서 권하지 않는다)
export function undoNotAllowed(sender: Sender) {
  const who = senderWho(sender);
  return `이미 ${who.to} 전해졌어요. ${callBack(sender)}`;
}

// ---------- 우편함과 편지 (12/28 사용자가 정한 시안) ----------
// 짧게, 소리 내 읽기 쉽게. 앱을 배우지 않아도 되는 말만 쓴다: 편지, 열기, 닫기, 다음.

export const LETTERS_NONE = "오늘은 편지가 없어요.";
export const LETTERS_DONE = "오늘은 다 하셨어요.";
export const LETTERS_DONE_FOR_NOW = "오늘은 여기까지예요.";
export function lettersHeadline(left: number, total: number) {
  if (left < total) return `편지가 ${left}통 남았어요.`;
  return total > 1 ? `편지가 ${total}통 왔어요.` : "편지가 왔어요.";
}
export const lettersLater = (n: number) => `남은 ${n}통은 내일 보셔도 돼요.`;
export const LETTERS_MORE = "지금 더 보기";
export const LETTERS_FAILED = "지금은 편지를 볼 수 없어요.";
// 다른 편지에는 답하셨는데 나머지를 못 불러왔을 때: 방금 하신 답이 사라졌다고 여기시지 않게 (12/29 UX 검토)
export const LETTERS_MAYBE_MORE = "편지가 더 있는지 지금은 볼 수 없어요.";
// 정해 두신 분께 연락드린 일을 못 불러왔을 때 (몰래 알리지 않기, D13)
export const NOTICES_FAILED =
  "알려 드릴 소식이 있는지 지금은 볼 수 없어요. 잠시 뒤에 다시 열어 주세요.";
export const RELOAD_BUTTON = "다시 열기";
export const LETTER_OPEN = "편지 열기";
export const LETTER_CLOSE = "편지 닫기";
export const LETTER_NEXT = "다음 편지";
export const LETTER_BACK = "뒤로 가기";
export const LETTER_WORD = "편지";
// 돈 나가는 날에서 방금 답하신 편지를 다시 열 때: "농협 통장 다시 보기"
export const letterAgain = (title: string) => `${title} 다시 보기`;
// 같은 편지의 다음 돈. 이름은 적지 않는다 (큰 버튼이라 옆 사람에게도 보인다)
export const LETTER_NEXT_ITEM = "다음";
export const LETTER_PREV_TAB = "이전";
export const LETTER_FROM = "통장안부";
// 봉투에는 받는 분만. 돈·은행 이름은 편지를 열어야 보인다 (D38)
export const envelopeTo = (callName: string) => `${callName} 님께`;
export const ENVELOPE_ASK = "답해 주세요";
export const LETTER_BAR = "통장안부 편지";
export const letterTo = (callName: string) => `${callName} 님`;
export const letterNth = (index: number, total: number) =>
  `${total}가지 중 ${ORDINALS[index] ?? `${index + 1}번째`}`;
// 한 통장에서 여럿이 나간 편지의 이름: "농협 통장"
export function accountTitle(institution: string) {
  const name = institution.trim();
  return /(통장|카드)$/.test(name) ? name : `${name} 통장`;
}
export const LETTER_ACCOUNT = "통장";
export const LETTER_CARD = "카드";
export const LETTER_ASK = "돈이 나갔나요?";
export const LETTER_ANSWERED = "답했어요";
export const letterCountLeft = (n: number) => `${n}가지 남았어요`;
export const LETTER_REASON_ASK = "왜 안 나갔나요?";
// 까닭을 모르셔도 바로 끝낼 수 있게 '모르겠어요'를 함께 둔다 (까닭 없이 기록)
export const LETTER_REASONS: { reason: ReasonCode | null; label: string }[] = [
  { reason: "balance", label: "돈이 모자랐어요" },
  { reason: "card_changed", label: "카드가 바뀌었어요" },
  { reason: "other", label: "다른 이유예요" },
  { reason: null, label: "모르겠어요" },
];
export const letterAskAgain = (date: string | null) =>
  `${askAgainWhen(date)} 다시 물어볼게요.`;
export const LETTER_CAN_CLOSE = "이제 닫으셔도 돼요.";

// 마지막 날 편지 (S20). 지금 눈앞의 우편함과 문자를 보시게 한다 (2-1, G8)
export const MONTH_LETTER_TITLE = "이번 달 마지막 날";
export const MONTH_LETTER_LOOK = "우편함과 문자를 봐 주세요.";
export function monthLetterAsk(itemNames: string | null) {
  const what = itemNames ? `${itemNames} 같은 돈이` : "매달 나가는 돈이";
  return `${what} 안 나갔다는 종이나 문자가 왔나요?`;
}

// 돈 나가는 날 (날짜별 목록)
export const DAYS_BUTTON = "돈 나가는 날 모두 보기";
export const DAYS_TITLE = "돈 나가는 날";
export const DAYS_ASK = "답해 주세요";
export const DAYS_AHEAD = "앞으로 나갈 돈";
export const DAYS_PAST = "지난 날짜";
export function dayDistance(days: number) {
  if (days === 0) return "오늘";
  if (days === 1) return "내일";
  if (days === -1) return "어제";
  return days > 0 ? `${days}일 뒤` : `${-days}일 전`;
}
// 우편함 화면의 한 줄들. 큰 글씨라 옆 사람에게도 보이므로 무슨 돈인지는 적지 않는다 (D38)
export function nextToGoLine(d0: string) {
  return `${monthDayKo(d0)}에 나갈 돈이 있어요.`;
}
export function homeProblemLine(count: number) {
  return count > 1 ? `확인이 필요한 돈이 ${count}가지 있어요.` : "확인이 필요한 돈이 있어요.";
}

// '도와주세요'를 언제 누르는지 (가이드라인 G14)
export const HELP_WHEN = "도움이 필요할 때 누르세요.";

// 어르신 화면에 오류 코드는 보이지 않는다 (가이드라인 2-8, G6)
export const ELDER_TRY_LATER = "잠시 뒤에 다시 열어 주세요.";
export const ELDER_SCREEN_FAILED = "지금은 화면을 볼 수 없어요.";

// ---------- 이번 달 요약 (D34, 우편함 아래 한 줄과 '돈 나가는 날') ----------
// 앱은 통장을 보지 않으니 "알려 주신 대로 적었어요"를 늘 붙인다 (가이드라인 3-6).

export type MonthStatus =
  | "paid"
  | "resolved"
  | "unpaid"
  | "unknown"
  | "upcoming"
  | "checking";

const monthDayKo = formatKoreanMonthDay;

export const MONTH_BASIS = "알려 주신 대로 적었어요.";

// 목록 한 줄의 상태 (날짜·항목은 앞줄에 있다). 토스식: 해요체·능동·소리 내 읽기 쉽게 (12/15 사용자)
const MONTH_STATUS_TEXT: Record<MonthStatus, string> = {
  paid: "나갔어요",
  resolved: "챙겨 주셨어요",
  unpaid: "안 나갔어요",
  unknown: "나갔는지 아직 못 들었어요",
  upcoming: "나갈 거예요",
  checking: "오늘 여쭤볼게요",
};

export function monthStatusText(
  status: MonthStatus,
  d0: string,
  today: string,
  sender: Sender,
) {
  if (status === "upcoming" && d0 === today) return "오늘 나가요";
  // 누가 챙겼는지 밝힌다 (12/24 UX 검토: 어르신이 '내가?' 하고 헷갈리지 않게)
  if (status === "resolved") return `${senderWho(sender).subj} 챙겨 드렸어요`;
  return MONTH_STATUS_TEXT[status];
}

// 발신인을 높이되 겹치는 높임(께서 ~ 주실)은 줄인다. 어르신을 높이는 말(드리다)을 쓴다 (12/15).
function senderSubject(sender: Sender) {
  return senderWho(sender).subj;
}

export function monthSenderCheck(sender: Sender) {
  if (sender.family) return `${senderWho(sender).also} 봤어요`;
  return `${senderSubject(sender)} 확인했어요`;
}

export function monthProblemHelp(sender: Sender) {
  return `${senderSubject(sender)} 함께 챙겨 드릴 거예요.`;
}

export const NO_REPLY_YET = "아직 답 없음";

// 발신인 미리 보기: 3일째 다시 여쭙는 항목 (S16)
export const REASK_LABEL = "다시 여쭘(3일째)";

// 발신인 화면에 보이는 답. 어르신 답은 사실이 아니라 말씀이라 누구의 말인지 붙인다
// (가이드라인 3-6, 12/15 UX 검토). "어르신 말씀: 아직 안 냈어요 (잊음)" / "발신인 기록: 나갔어요"
export function replyLabel(
  kind: string,
  reason: string | null,
  source?: string | null,
) {
  const answer = ANSWER_BUTTONS.find((b) => b.kind === kind)?.label ?? kind;
  const reasonLabel = REASON_BUTTONS.find((r) => r.reason === reason)?.label;
  const said = reasonLabel ? `${answer} (${reasonLabel})` : answer;
  return `${source === "sender" ? "대신 적은 답" : "어르신 말씀"}: ${said}`;
}

// ---------- 그만 받기 (S14, decisions D12, 지킬 것 3) ----------

// 어르신 화면 설정. 되묻기는 한 번뿐.
export const STOP_BUTTON = "편지 그만 받기";
export const STOP_QUESTION = "이번 달만 쉴까요, 아예 멈출까요?";
export const STOP_MONTH = "이번 달만 쉴게요";
export const STOP_ALL = "아예 멈출게요";
export const STOP_CANCEL = "아니에요, 계속 받을게요";
export const PAUSED_NOTE = "이번 달은 쉬어요. 다음 달에 다시 여쭤볼게요.";

// 발신인 이름이 비어 있을 때 (어르신이 발신인을 부르는 이름, 12/14 사용자 결정)
export const SENDER_FALLBACK = "처음 연결해 드린 분";

// 어르신 화면에서 발신인을 가리키는 말. 발신인은 성함만 넣고, 앱이 '님'을 붙인다 (12/15 사용자).
// 국립국어원: '님'이 '씨'보다 높임, 이름 뒤는 띄어 쓴다('홍길동 님'). 이미 '님'으로 끝나면(선생님 등) 그대로.
export function senderName(senderLabel: string | null) {
  const label = (senderLabel ?? "").trim();
  if (!label) return SENDER_FALLBACK;
  return label.endsWith("님") ? label : `${label} 님`;
}

// 어르신 화면에서 발신인을 부르는 말 한 벌. 가족 모드면 자녀 이름에 '님·께'를 빼고 부르듯이:
// "수진이에게 알렸어요", "수진이가 전화로 여쭤볼 거예요" (D35 2단계, 12/23 UX 검토)
export type Sender = { label: string | null; family: boolean };
const FAMILY_WORDS = [
  "아들",
  "딸",
  "손자",
  "손녀",
  "사위",
  "며느리",
  "막내",
  "언니",
  "오빠",
  "누나",
  "동생",
];
export function senderWho(sender: Sender) {
  const label = (sender.label ?? "").trim();
  // '님'으로 끝나면(선생님 등) 가족 말투를 쓰지 않는다 (12/23 개발자 검토)
  if (sender.family && label && !label.endsWith("님")) {
    // 아들·큰딸 같은 호칭은 '이'를 붙이지 않는다: "아들이 전화 드릴 거예요"
    if (FAMILY_WORDS.some((w) => label.endsWith(w))) {
      return {
        to: `${label}에게`,
        subj: `${label}${josa(label, "이", "가")}`,
        also: `${label}도`,
      };
    }
    const name = `${label}${josa(label, "이", "")}`; // 수진 → 수진이, 민수 → 민수
    return { to: `${name}에게`, subj: `${name}가`, also: `${name}도` };
  }
  const name = senderName(sender.label);
  return {
    to: `${name}께`,
    subj: `${name}${josa(name, "이", "가")}`,
    also: `${name}도`,
  };
}

// 전화로 다시 여쭙는다는 말. 가족 사이는 가볍게 '전화 드릴 거예요' (12/23 UX 검토)
function callBack(sender: Sender) {
  const who = senderWho(sender);
  return sender.family
    ? `${who.subj} 전화 드릴 거예요.`
    : `${who.subj} 전화로 여쭤볼 거예요.`;
}

// 가족 모드 처음 연결 뒤 한 번 (D35 2단계). 어르신이 아시고 괜찮다고 하셔야 물음이 간다 (D13).
export function familyShareNote(sender: Sender) {
  return `여기서 누르신 답은 ${senderWho(sender).also} 같이 봐요.`;
}
export const FAMILY_SHARE_SAFE =
  "통장안부는 돈이나 비밀번호를 절대 묻지 않아요. 그런 걸 묻는 알림은 저희가 아니에요.";
export function familyShareNo(sender: Sender) {
  return `싫으시면 ${senderWho(sender).to} 말씀해 주세요.`;
}
export const FAMILY_SHARE_OK = "네, 괜찮아요";

// 누가 멈췄는지 어르신께도 보인다: 발신인이 몰래 멈추지 못하게 (12/24 PM 검토, 3-7)
export function stoppedNote(sender: Sender, stoppedBy?: string | null) {
  const who = senderWho(sender);
  const head =
    stoppedBy === "sender"
      ? `${who.subj} 알림을 멈췄어요.`
      : "알림을 멈췄어요.";
  return `${head} 다시 받고 싶으시면 ${who.to} 말씀해 주세요.`;
}

// 발신인 화면
export const RESUME_BUTTON = "다시 시작";
// 발신인 [알림 멈추기] (D12 고침, 12/24 사용자 "추천대로 만들어"). 진행 중일 때만 상태 줄에.
export const SENDER_STOP_BUTTON = "알림 멈추기";
export const SENDER_STOP_CONFIRM =
  "어르신이 그만 받겠다고 하셨나요? 멈추면 물음이 더 나가지 않아요. 다시 시작은 여기서 할 수 있어요.";
export const SENDER_STOPPED = "멈췄어요. 어르신 화면에도 멈췄다고 보여요.";
export const TODO_SENDER_STOPPED_SHORT = "알림을 멈췄어요";
// 연결 칸: 크롬이 묻는 '허용'은 한 번뿐이라 처음에 함께 (12/24 PM 검토)
export const CONNECT_ALLOW_TOGETHER =
  "'허용'은 어르신과 함께 눌러 주세요. '차단'을 누르면 휴대폰 설정에서만 풀 수 있어요.";
export const RESUMED = "다시 시작했어요. 다음 물음부터 나가요.";
export const TODO_STOPPED_SHORT = "알림을 아예 멈추셨어요";
export const TODO_STOPPED = `${TODO_STOPPED_SHORT} — 다시 시작은 어르신이 말씀하실 때만`;

// ---------- 도와주세요 (S15, decisions D13·D22) ----------

// 어르신 화면
export const HELP_BUTTON = "도와주세요";
export const CALL_119 = "119 전화";
export const CALL_119_IF_URGENT = "급하시면 119에 전화하세요.";
// 밤·주말엔 발신인이 바로 못 볼 수 있어 미리 말씀드린다 (가이드라인 (다), 12/14)
export function helpSentNote(sender: Sender) {
  return `${senderWho(sender).to} 알렸어요. 바로 연락이 안 될 수도 있어요. ${CALL_119_IF_URGENT}`;
}
// 발신인 휴대폰에 알림이 갔는지 확인하지 못했을 때 (12/29 UX 검토, 거짓 안심 금지 3-6).
// 요청은 저장되어 발신인 '오늘' 화면에 보인다. 급하신 분이 하실 일을 먼저 말한다.
export function helpNotReachedNote(sender: Sender) {
  const { to } = senderWho(sender);
  return `${to} 알림이 가지 않았을 수 있어요. ${CALL_119_IF_URGENT} 급하지 않으시면 ${to} 직접 전화해 주세요.`;
}
export const HELP_SENDING = "알리는 중…";
export const HELP_FAILED = `아직 알리지 못했어요. ${CALL_119_IF_URGENT} 급하지 않으시면 '도와주세요'를 다시 눌러 주세요.`;
export const HELP_NOT_CONNECTED = `${ELDER_NOT_CONNECTED} ${CALL_119_IF_URGENT}`;

// 정해 두신 지정인께 연락드린 일 (몰래 알리지 않기, D13).
// 돈 일이면 무슨 일인지까지: "…12월 10일 관리비 일로 연락드렸어요" (12/15, 가이드라인 2-9)
// 항목 이름을 빼 달라고 하셨으면 "12월 10일 자동이체 일로". 도와주세요 연락은 그대로.
export function guardianNotifiedNote(
  guardianName: string,
  about?: { d0: string; itemName: string | null } | null,
) {
  if (!about) return `정해 두신 대로 ${guardianName} 님께 연락드렸어요.`;
  const what = `${formatKoreanMonthDay(about.d0)} ${about.itemName ?? "자동이체"}`;
  return `정해 두신 대로 ${guardianName} 님께 ${what} 일로 연락드렸어요.`;
}

// S18: 답이 없어서 지정인께 안부 전화를 부탁드린 일. 항목·날짜는 말하지 않는다 (12/23 UX 검토)
export function guardianNoReplyNote(guardianName: string) {
  return `정해 두신 대로 ${guardianName} 님께 안부 전화를 부탁드렸어요.`;
}

// S14: 아예 멈추셨다고 지정인께 알려 드린 일 (어르신 멈춘 화면에 7일, '보냄' 기록 뒤에만).
// 바로 위 "알림을 멈췄어요"와 같은 말로 (12/16 UX 검토 2-9). 두 분이면 "김영희 님, 박철수 님께".
export function guardianStopNotifiedNote(guardianNames: string[]) {
  const who = guardianNames.map((n) => `${n} 님`).join(", ");
  return `정해 두신 대로 ${who}께 알림을 멈추셨다고 알려 드렸어요.`;
}

// S14: 아예 멈추셨다고 지정인께 (사실은 '습니다'). 돈 이야기 없음.
export function guardianStoppedText(elderName: string) {
  return [
    guardianHeader(elderName),
    `${elderName}님이 통장안부 알림을 멈추셨습니다.`,
    // 앞으로 어떻게 되는지 사실로 (12/16 UX 검토 2-9·3-6: "할 일 없어요"는 거짓 안심)
    "앞으로 자동이체 일로는 이 번호로 문자를 보내지 않습니다.",
  ].join("\n");
}

// 지정인 문자 (발신인 휴대폰에서 보냄). 금액 없음.
export function guardianHelpText(elderName: string) {
  return [
    guardianHeader(elderName),
    `${elderName}님이 도와 달라고 하셨습니다.`,
    GUARDIAN_HELP_ASK,
  ].join("\n");
}

// 발신인 '지금 할 일' 맨 위 빨간 칸
export const TODO_HELP = "도와 달라고 하셨어요";
// 지정인이 없거나 동의 전이면 발신인이 바로 전화 (D35 1단계: 가족·복지관 둘 다에 맞는 말)
// 가족 모드면 자녀가 부르는 말로 (예: "→ 바로 어머니께 전화 드리기", D35 2단계)
export function helpNoGuardian(familyTitle: string | null) {
  const ask = '"무슨 일 있으세요? 지금 도와드릴까요?"';
  // 가족 모드: 호칭+조사가 어색해지지 않게 호칭 없이 (12/23 UX 검토)
  return familyTitle
    ? '→ 바로 전화 드리기: "무슨 일 있으세요? 어디 불편하세요?"'
    : `→ 바로 어르신께 전화로 여쭙기: ${ask}`;
}

// '지금 할 일'에서 어르신을 가리키는 말: 가족 모드면 "어머니", 아니면 "김순자님" (D35 2단계)
export function elderDisplayName(e: {
  call_name: string;
  family?: boolean | null;
  family_title?: string | null;
}) {
  return e.family && e.family_title ? e.family_title : `${e.call_name} 님`;
}
// 지정인 문자 버튼 (12/23 사용자·UX 검토). 휴대폰은 [문자 보내기] 한 번에 문자 앱 열기 + 기록,
// 컴퓨터는 문자 앱이 안 열리니 [문안 복사] → 휴대폰으로 보낸 뒤 [보냈어요]. 앱은 실제로 보냈는지 모른다 (D22).
export const SMS_OPEN = "문자 보내기";
export const SMS_COPY = "문안 복사";
export const SMS_COPIED = "✓ 복사했어요";
export const SMS_COPY_FAILED =
  "복사하지 못했어요. 번호와 문안을 직접 옮겨 주세요.";
export const SMS_MARK_SENT = "보냈다고 적기"; // 앱은 적기만 한다 (D22, 12/23 사용자·UX 검토)
export const SMS_MARKING = "적는 중…";
export const smsSentNote = (time: string) => `✓ 보냈다고 적었어요 (${time})`;
export const SMS_UNDO = "적은 것 되돌리기";
export const SMS_UNDO_TOO_LATE = "오늘 적은 것만 되돌릴 수 있어요.";
export const HELP_HANDLED = "확인함";

// 전화하라고 안내하는 칸의 버튼 (12/29 UX 검토). 휴대폰은 전화 앱을 열고, 컴퓨터는 번호를 보여 준다.
export const CALL_BUTTON = "전화하기";
// 지정인과 헷갈리지 않게 누구에게 거는지 (도와주세요 칸·지정인 칸)
export const callButtonTo = (displayName: string) => `${displayName}께 전화하기`;
export const CALL_SHOW_NUMBER = "번호 보기";
export const callNumber = (phone: string) => `전화번호 ${phone}`;

// 발신인 휴대폰 알림 (B 묶음). 링크 없음. 누르면 '오늘' 화면이 열린다.
export function senderHelpPush(elderName: string) {
  return `${elderName} 님이 도와 달라고 하셨어요. 통장안부 '오늘' 화면을 열어 주세요.`;
}
export const SENDER_PUSH_TITLE = "'도와주세요' 알림";
export const SENDER_PUSH_HINT =
  "어르신이 '도와주세요'를 누르시면 이 휴대폰으로 알림이 와요.";
export const SENDER_PUSH_ON_BUTTON = "이 휴대폰으로 받기";
export const SENDER_PUSH_ON = "이 휴대폰으로 받고 있어요.";
export const SENDER_PUSH_DENIED =
  "이 브라우저에서 알림이 막혀 있어요. 브라우저 설정에서 허용해 주세요.";
export const SENDER_PUSH_UNSUPPORTED =
  "이 브라우저에서는 알림을 받을 수 없어요. 휴대폰 홈 화면에 추가한 뒤 다시 열어 주세요.";
// 컴퓨터에서 켰을 때 '이 휴대폰으로'는 틀린 말이라 나눈다 (12/29 UX 검토)
export const SENDER_PUSH_ON_BUTTON_PC = "이 컴퓨터로 받기";
export const SENDER_PUSH_ON_PC =
  "이 컴퓨터로 받고 있어요. 밖에서도 받으시려면 휴대폰에서도 켜 주세요.";
// 알림을 받을 곳이 하나도 없을 때 '지금 할 일'에 (12/29 UX 검토)
export const SENDER_PUSH_MISSING =
  "'도와주세요'를 누르셔도 알림을 받을 휴대폰이 없어요";
export const SENDER_PUSH_MISSING_DO =
  "→ 휴대폰으로 이 화면을 열어 '이 휴대폰으로 받기' 누르기";
// 시험 알림: 켜 둔 알림이 정말 오는지 발신인이 스스로 본다
export const SENDER_TEST_BUTTON = "시험 알림 받기";
export const SENDER_TEST_SENDING = "보내는 중…";
export const SENDER_TEST_PUSH =
  "시험 알림이에요. 어르신이 '도와주세요'를 누르시면 이렇게 알려 드려요.";
export const SENDER_TEST_SENT =
  "보냈어요. 알림이 왔는지 봐 주세요. 안 왔으면 기기 설정에서 알림을 허용해 주세요.";
export const SENDER_TEST_FAILED =
  "알림이 가지 않았어요. 이 화면을 닫았다가 다시 연 뒤 눌러 주세요.";
export const SENDER_PUSH_FAILED =
  "알림을 켜지 못했어요. 잠시 뒤에 다시 눌러 주세요.";

// ---------- 발신인 대신 기록·답 현황 (S13, decisions D9·D24) ----------

export const RECORD_TITLE = "회차와 답";
export const RECORD_EMPTY =
  "아직 여쭌 회차가 없어요. 다음 날 묻기가 나가면 여기에 생겨요.";
export const RECORD_OPEN = "대신 기록하기";
export const RECORD_FIX = "답 수정";
export const RECORD_CLOSE = "닫기";
export const RECORD_SAVE = "기록하기";
export const RECORD_SAVED = "기록했어요.";
export const RECORD_KIND_LABEL = "어르신 답";
export const RECORD_REASON_LABEL = "까닭 (몰라도 괜찮아요)";
export const RECORD_NO_REASON = "모름·안 물음";
export const RECORD_NOTE_LABEL = "메모 (그분 말을 짧게, 100자까지)";
export const RECORD_NOTE_HINT = "금액·계좌번호는 적지 마세요.";
export const RECORD_NOTE_MAX = 100;
export const RECORD_HISTORY = "앞선 답";
// 어르신이 '잘못 눌렀어요'로 되돌린 답도 앞선 답에 보인다 (12/15 UX 검토, 3-6). 읽기만, 할 일 아님.
export const RECORD_UNDONE_MARK = "(잘못 눌렀다고 되돌리심)";
export const RECORD_INITIATED_LABEL =
  "어르신이 먼저 연락하셨어요 (전화·문자로 먼저 물으심)";
export const RECORD_INITIATED_MARK = "먼저 연락하심";

// '지금 할 일' (/today 맨 위)
export const TODO_TITLE = "지금 할 일";
export const TODO_NONE = "지금 할 일이 없어요.";
// 안부 알림이 가기 전에 남은 일 한 가지 (D40, lib/setup-steps.ts)
export const TODO_NO_ELDER = "아직 등록한 분이 없어요";
export const TODO_NO_ELDER_DO = "→ 안부를 여쭐 분 등록하기";
export const SETUP_NOT_YET = "아직 안부 알림이 가지 않아요";
export const SETUP_LABEL = "시작 전";
export const SETUP_DO = {
  item: "→ 매달 나가는 돈 넣거나 켜기",
  connect: "→ 휴대폰 연결하기",
  consent: "→ 그분 휴대폰에서 '네, 괜찮아요' 누르시기. 그다음은 '알림 받기'",
  push: "→ 그분 휴대폰에서 '알림 받기' 함께 누르기",
} as const;
export const TODO_FAILED =
  "지금 할 일을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.";
// 도와주세요 칸은 보이는데 나머지를 못 불러왔을 때 (12/29 UX 검토)
export const TODO_REST_FAILED =
  "나머지 할 일을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.";
export const HELP_GUARDIANS_FAILED =
  "지정인을 불러오지 못했어요. 먼저 어르신께 전화해 주세요.";
// 한 줄 = [누가 · 무엇 · 언제 — 어르신 말씀] + 굵게 [할 일·여쭐 말] (가이드라인 3-1, 12/15 UX 검토)
export const TODO_WAITING = "아직 답이 없어요";
export const TODO_WAITING_DO = "→ 기다리기. 다시 여쭤도 답이 없으면 전화";
export function todoAskUnpaid(itemName: string) {
  return `→ 전화로 여쭙기: "${itemName} 잘 나갔는지, 도와드릴 게 있는지"`;
}
// 7일째(2주를 고르셨으면 14일째) 지정인 문자 (S17, 12/15 UX 검토)
// S19 단계 (12/23 UX 검토): 25·45일째는 맨 앞에 "급해요 ·", 끝에 단계
export const TODO_URGENT_PREFIX = "급해요 · ";
export function todoStage(days: number, s: { second: boolean; last: boolean }) {
  return `${days}일째${s.second ? " · 두 번째" : ""}${s.last ? " · 마지막" : ""}`;
}
export function todoNoMoreSms(itemName: string) {
  return `→ 앱이 보낼 문자는 여기까지예요. 전화로 여쭙기: "${itemName} 잘 나갔는지, 도와드릴 게 있는지"`;
}
export const TODO_GUARDIAN_DO = "→ 지정인께 안부 전화 부탁 문자 보내기";
// 모두 보냈으면 그날 안에는 칸을 회색으로 남긴다 (12/23 UX 검토)
export const TODO_GUARDIAN_DONE = "오늘 보냈다고 적었어요";
// 할 일 없는 줄(답 기다림 등)을 묶은 접힌 줄 (12/23 PM·UX 검토)
export const todoWaitingFold = (n: number) => `기다리는 중 ${n}건 ▾`;
export const TODO_GUARDIAN_ONE_LEFT = "한 분 남았어요";
export const TODO_GUARDIAN_STOP_DO = "→ 지정인께 알림을 멈추셨다고 문자 보내기";
export function todoNoGuardian(days: number, itemName: string) {
  return `→ ${days}일째. 다시 전화로 여쭙기: "${itemName} 잘 나갔는지, 도와드릴 게 있는지"`;
}

// S18 답 없음 칸 (12/23 UX 검토)
export const todoNoReply = (days: number) => `여쭌 지 ${days}일째 답이 없어요`;
export const TODO_NO_REPLY_PUSH_OFF =
  "휴대폰 알림이 안 닿아요 — 물음을 못 보셨을 수 있어요";
export const TODO_NO_REPLY_PUSH_OFF_DO =
  "→ 먼저 어르신께 전화. 안 받으시면 지정인께 문자 보내기";
export const TODO_NO_REPLY_NO_GUARDIAN =
  '→ 전화로 여쭙기: "요즘 별일 없으신지, 알림이 잘 보이시는지"';
export const TODO_NO_REPLY_SENT = "아직 답이 없어요 · 지정인께 보냄";
export const todoNextMonthEnd = (date: string) =>
  `→ 다음은 ${formatKoreanMonthDay(date)} 마지막 날 물음`;
export const SAMPLE_NO_REPLY_TITLE = "답이 오래 없을 때";
export const SAMPLE_NO_REPLY_PARTIAL_TITLE = "몇 가지에만 답하셨을 때";

export function todoAskUnknown(itemName: string) {
  return `→ 전화로 여쭙기: "은행 문자나 통장에 ${itemName} 빠진 게 보이시는지"`;
}
// G7 알림 끊김 (12/22 UX 검토·사용자 "추천으로 해"). '꺼져 있어요'는 쓰지 않는다:
// 어르신이 끄신 것처럼 들리고 '아예 끄셨어요'(멈춤)와 헷갈린다 (가이드라인 2-9, 3-6).
export const PUSH_OFF_LABEL = "알림 안 닿음";
export function todoPushOff(nextAsk: string | null) {
  return `휴대폰 알림이 안 닿아요${nextAsk ? ` · 다음 물음 ${formatKoreanMonthDay(nextAsk)}` : ""}`;
}
export const TODO_NOT_DELIVERED = "오늘 물음 안 닿음";
// 화면을 열기만 해도 저절로 다시 이어진다 (권한이 '허용'이면). '차단'이면 설정에서 풀어야 한다.
const OPEN_SCREEN_ASK = '"통장안부 화면을 한 번 열어 봐 주실 수 있으세요?"';
export const TODO_PUSH_OFF_OPEN = `→ 전화로 여쭙기: ${OPEN_SCREEN_ASK}`;
// 그 화면에서는 알림을 켤 수 없을 때: 화면을 열어도 안 고쳐진다 (12/24 UX 검토·사용자 "추천으로 해")
export const TODO_PUSH_OFF_UNSUPPORTED =
  "→ 찾아뵐 때 크롬에서 다시 연결하기 (홈 화면에 추가 → '알림 받기')";
// 끊긴 까닭마다 할 일 한 줄 ('오늘'과 어르신 상세에서 같게)
export function pushOffTodo(why: "denied" | "unsupported" | "gone") {
  if (why === "denied") return TODO_PUSH_OFF_BLOCKED;
  if (why === "unsupported") return TODO_PUSH_OFF_UNSUPPORTED;
  return TODO_PUSH_OFF_OPEN;
}
// 어르신 상세의 휴대폰 칸 알림 상태 ('오늘'과 같은 낱말, '꺼짐'은 쓰지 않음, 12/24 UX 검토)
export const DEVICE_PUSH_STATUS = {
  consent: "'네, 괜찮아요'를 누르시기를 기다리는 중",
  on: "알림 켜짐",
  denied: "알림 안 닿음 · 휴대폰에서 알림을 차단해 두셨어요",
  unsupported: "알림 안 닿음 · 이 휴대폰 화면에서는 알림을 켤 수 없어요",
  gone: "알림 안 닿음 · 보낸 알림이 닿지 않았어요",
  none: "알림 안 닿음 · '알림 받기'를 아직 누르지 않으셨어요",
} as const;
export const TODO_PUSH_OFF_BLOCKED =
  "→ 전화로 함께 휴대폰 설정에서 알림 허용하기 (어려우시면 찾아뵐 때)";
// 보낸 날 안 닿았을 때: 물을 것과 고칠 것을 한 줄에 (G12)
// notStarted: 아직 연결 전이면 열어 볼 화면이 없으니 여쭙기만 (D40)
export function todoNotDelivered(itemNames: string[], blocked: boolean, notStarted = false) {
  const ask =
    itemNames.length > 0
      ? `"${itemNames.join("·")} 잘 나갔는지"`
      : '"잘 나갔는지"';
  if (notStarted) return `→ 전화로 여쭙기: ${ask}`;
  return blocked
    ? `→ 전화로 여쭙기: ${ask} + 휴대폰 설정에서 알림 허용하기`
    : `→ 전화로 여쭙기: ${ask} + "화면 한 번 열어 봐 주세요"`;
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

// ---------- S20 매달 마지막 날 물음 (D11·D30, 12/16 UX 검토) ----------
// 기억을 묻지 않고 지금 눈앞의 우편함·문자를 보시게 한다 (가이드라인 2-1, G8). 돈·은행 이름 없음 (D38).
export const MONTH_END_PUSH =
  "오늘은 이번 달 마지막 날이에요.\n우편함과 휴대폰 문자를 한번 봐 주세요.";
// 우편함·문자를 보시라고 하면 사기 문자 링크를 누르실 수 있어서 (12/18 사용자, 2-10)
export const MONTH_END_LINK_WARN = "문자 속 링크는 누르지 마세요.";
export const MONTH_END_BUTTONS = [
  { answer: "none", label: "안 왔어요" },
  { answer: "came", label: "왔어요" },
  { answer: "unknown", label: "모르겠어요" },
] as const;
export type MonthAnswer = (typeof MONTH_END_BUTTONS)[number]["answer"];
export function monthEndThanks(answer: MonthAnswer, sender: Sender) {
  if (answer === "none")
    return "알려 주셔서 고마워요. 다음 달에 또 여쭤볼게요.";
  return `알려 주셔서 고마워요. ${callBack(sender)}`;
}

// 발신인 '지금 할 일' (S20)
export function monthEndTodo(answer: "came" | "unknown") {
  return answer === "came"
    ? {
        said: "마지막 날: 고지서·'안 나갔다'는 연락이 왔다고 하심",
        todo: '→ 전화로 여쭙기: "어디서 온 종이·문자인지 읽어 주실 수 있으세요?" → 아래에서 항목 고르기',
      }
    : {
        said: "마지막 날: 고지서·연락이 왔는지 모르겠다고 하심",
        todo: "→ 전화로 우편함·문자를 같이 봐 드리기 → 아래에서 항목 고르기",
      };
}
export const MONTH_END_NOT_BILL = "아니었어요 (고지서·미납 연락 아님)";
// 고를 항목을 못 불러오면 [아니었어요]도 감춘다: 고를 것이 없어 보여 잘못 닫지 않게 (12/29 UX 검토)
export const MONTH_END_ITEMS_FAILED =
  "항목을 불러오지 못했어요. 다시 불러온 뒤 골라 주세요.";
export const MONTH_END_PICK_FAILED =
  "고르지 못했어요. 새로고침한 뒤 다시 눌러 주세요.";
// 고른 회차 줄 끝에 (★★·★를 말로, 미납이라 단정하지 않음 3-6)
export const MONTH_MARK_NOTE =
  "→ 마지막 날 '고지서 왔어요' (안 나갔을 수 있어요)";

// ---------- S21 지표 화면 (PRD 5장, D16·D32, 12/22 UX 검토·사용자 "추천으로 해") ----------
// 실험 중간 숫자를 결과로 오해하지 않게 맨 위에 판정 상태를 한 줄로 (가이드라인 3-6).
// 12/23 사용자 "왜 있는지, '3월 말에 정해져요'가 무슨 말인지 모르겠음" → 이름·설명·결론 날짜 (UX 검토)
// 결론 규칙은 PRD 5장: 목표 1·2·3을 모두 넘으면 다음 단계, 첫 두 달에 2명 이상 그만두시면 방식을 바꿈.
export const METRICS_TITLE = "실험 결과";
export const METRICS_ABOUT =
  "1~3월 실험이 잘 됐는지 보는 화면이에요. 아래 목표 3개를 모두 넘으면 다음 단계로 가요.";
export function metricsHeadline(met: number) {
  return `지금 3개 중 ${met}개 넘음 · 결론은 3월 31일`;
}
export const METRICS_LOAD_FAILED =
  "실험 결과를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.";
export const METRICS_TRIAL_NOTE = "12월 시험 기록이에요. 결론에는 안 들어가요.";
export const METRICS_TRIAL_LINK = "12월 시험 (결론에는 안 들어가요)";
export const METRICS_MAIN_LINK = "실험 기간(1~3월) 보기";
// 목표를 넘은 줄 끝 (실험 기간 화면에서만)
const passed = (met: boolean | undefined) => (met ? " ✓ 넘음" : "");
export const metricsStayed = (goal: number, now: number, met?: boolean) =>
  `① 석 달 계속 답하신 분 · 목표 ${goal}명 이상 · 지금 ${now}명${passed(met)}`;
export function metricsAnswerRate(
  goal: number,
  rate: number | null,
  met?: boolean,
) {
  const nowText = rate === null ? "아직 없음" : `${Math.round(rate * 100)}%`;
  return `② 답한 비율 · 목표 ${Math.round(goal * 100)}% 이상 · 지금 ${nowText}${passed(met)}`;
}
export const metricsAnswerCount = (self: number, reached: number) =>
  `물음 ${reached}개 중 ${self}개에 직접 답하심`;
export const metricsSenderAnswered = (n: number) =>
  `전화로 여쭤 적은 답 ${n}개 (위 비율에는 안 셈)`;
export const metricsInitiated = (goal: number, now: number, met?: boolean) =>
  `③ 먼저 연락하신 분 · 목표 ${goal}명 이상 · 지금 ${now}명${passed(met)}`;
export const METRICS_INITIATED_HOW = "세는 것: 먼저 연락하심 · 도와주세요";
export const metricsQuit = (limit: number, now: number) =>
  `그만두신 분 · 첫 두 달에 ${limit}명 이상 그만두시면 방식을 바꿔요 · 지금 ${now}명`;
export const METRICS_COUNTS_TITLE = "생길 때마다 센 것 (목표 없음)";
export const metricsStar = (n: number) =>
  `★ '안 나갔어요'·'모르겠어요' — ${n}번`;
export const STAR_REASON_LABEL: Record<string, string> = {
  balance: "잔고",
  card_changed: "카드 바뀜",
  busy: "바빴음",
  forgot: "잊음",
  other: "그 밖",
  unknown: "모르겠어요",
  none: "까닭 안 고름",
  month: "마지막 날 고지서로 찾음",
};
export const metricsHollowStar = (n: number) =>
  `☆ 3일째 다시 여쭈어도 답 없음 — ${n}번`;
export const metricsDoubleStar = (n: number) =>
  `★★ 어르신 말씀 '나갔어요' 뒤 마지막 날 고지서 옴 — ${n}번`;
export const metricsGuardian = (sent: number, followed: number, days: number) =>
  `지정인 문자 ${sent}통 · 그 뒤 ${days}일 안에 답이나 대신 기록이 이어짐 ${followed}번`;
export const metricsStops = (month: number, all: number) =>
  `'이번 달만 쉼' ${month}번 · '아예 멈춤' ${all}번 (12월 22일부터 셈)`;
export const metricsPerElder = (trial: boolean) =>
  `어르신별로 보기 (${trial ? "12월 시험" : "1~3월"})`;
export const METRICS_PER_ELDER_TRIAL_HINT = "12월은 아래 '12월 시험'에서 봐요";
export const METRICS_QUIT_MARK = "아예 멈추심";
// S22: 지운 분은 이름 없이 숫자만 더해 센다. 기간 안에 지운 분은 '그만두신 분'으로 (12/22 사용자)
export const metricsDeleted = (n: number) =>
  `기록을 지운 분 ${n}명 — 이름 없이 숫자만 더해 셈 (기간 안에 지우셨으면 그만두신 분으로)`;

// ---------- S22 기록 전부 지우기 (D15, 12/22 UX 검토·사용자 "추천으로 해") ----------
export const DELETE_SECTION = "기록 지우기";
export const DELETE_BUTTON = "기록 전부 지우기";
export function deleteWarning(callName: string) {
  return `${callName} 님의 정보·항목·지정인·답 기록이 모두 지워져요. 어르신 휴대폰에는 알림이 더 가지 않고, 처음 연결 화면으로 돌아가요. 되돌릴 수 없어요.`;
}
export const DELETE_METRICS_NOTE = "실험 결과 숫자는 이름 없이 남아요.";
// 이름 끝 받침에 따라 '을/를'이 달라져 조사 없이 쓴다
export const deleteNameLabel = (callName: string) =>
  `확인하려면 이름을 써 주세요: ${callName}`;
export const DELETE_CANCEL = "취소";
export const DELETE_CONFIRM = "전부 지우기";
export const DELETE_WORKING = "지우는 중…";
export const DELETE_NAME_MISMATCH =
  "써 주신 이름이 달라요. 성함을 그대로 써 주세요.";
export const DELETE_FAILED = "지우지 못했어요. 잠시 뒤에 다시 시도해 주세요.";
// 어르신 목록 (12/23): 새 어르신 등록은 접어 둔다
// 등록할 때 고르는 사이 (D40). 가족이면 처음 연결한 뒤 "같이 봐요"에 괜찮다고 하셔야 물음이 간다.
export const RELATION_LABEL = "안부를 여쭐 분과 어떤 사이인가요?";
export const RELATION_NEEDED = "어떤 사이인지 골라 주세요.";
export const RELATION_FIXED = "등록한 뒤에는 바꿀 수 없어요.";
export const RELATION_FAMILY = "가족이에요";
export const RELATION_OTHER = "가족이 아니에요";
export const FAMILY_NAME_HINT =
  "그분 휴대폰에 '수진이도 같이 봐요'처럼 보여요. 성 없이 넣어 주세요.";
export const FAMILY_NAME_NEEDED =
  "내 이름을 넣어 주세요. 누가 같이 보는지 그분께 알려 드려요.";
export const NEW_ELDER_TITLE = "새 어르신 등록 ▾";
export const DELETED_DONE = "한 분의 기록을 지웠어요";

// S23 관리자 화면 (12/22 UX 검토). 숫자만 보인다. 어르신 이름·답·전화번호는 없다 (D17).
export const ADMIN_TITLE = "관리";
export const ADMIN_NOT_ALLOWED = "볼 수 없는 화면이에요.";
export const ADMIN_BACK = "오늘로 돌아가기";
export const ADMIN_LOAD_FAILED = "목록을 불러오지 못했어요.";
export const ADMIN_EMPTY = "발신인이 없어요.";
export const ADMIN_ME = "나";
export const ADMIN_COLUMNS = {
  email: "이메일",
  joined: "가입한 날",
  elders: "어르신",
  asks: "이번 달 보낸 물음",
  lastLogin: "마지막 로그인",
  status: "상태",
} as const;
export const ADMIN_ACTIVE = "사용 중";
export const ADMIN_SUSPENDED = "정지됨";
export const ADMIN_NEVER = "없음";
export const ADMIN_HOW_TO_SUSPEND =
  "정지·풀기는 Supabase에서 해요 (docs/slices.md S23).";
export const adminCount = (n: number) => `${n}명`;

// S23 정지된 발신인이 로그인했을 때
export const SUSPENDED_TITLE = "이 계정은 지금 쓸 수 없어요.";
export const SUSPENDED_ALERTS = "어르신께 가는 알림도 멈춰 있어요.";
export const SUSPENDED_WHAT_TO_DO =
  "다시 쓰시려면 처음 계정을 만들어 드린 분께 연락해 주세요.";

// 지정인 한 명 빼기 (12/23 보안 검토)
export const GUARDIAN_DELETE = "이 지정인 빼기";
// 버튼 순서·취소 말은 '기록 전부 지우기'(S22)와 같게. 누구를 빼는지 버튼에도 (12/23 UX 검토)
export const guardianDeleteConfirm = (name: string) => `${name} 님 빼기`;
export function guardianDeleteWarn(name: string) {
  return `${name} 님을 빼면 전화번호와 이분께 보낸 문자 기록이 지워지고, 되돌릴 수 없어요.`;
}
