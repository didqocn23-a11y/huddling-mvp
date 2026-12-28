// 어르신 화면의 '편지' (12/28 사용자가 정한 시안: 같은 날·같은 통장 = 한 통, 안에서는 하나씩 묻기).
// 여기에는 묶고 고르는 규칙만 둔다. 문장은 lib/messages.ts, 날짜 계산은 lib/schedule.ts (D26).

import { groupOf } from "./item-kinds";

// 하루에 먼저 보여 드리는 편지 수. 나머지는 다음 날, 또는 '지금 더 보기'로 [가정: 실제 어르신 확인 전]
export const LETTERS_A_DAY = 3;

export type LetterQuestion = {
  id: string; // 회차 id
  name: string;
  institution: string;
  kind: string;
  d0: string;
  askAgainDate: string | null;
};

export type MoneyLetter = {
  type: "money";
  key: string; // 첫 물음의 id
  d0: string;
  title: string;
  questions: LetterQuestion[];
};

// S20 마지막 날 물음도 편지 한 통. 늘 맨 끝 (어제 일을 먼저 여쭙는다, 12/16 UX 검토)
export type MonthLetter = {
  type: "month";
  key: string; // 마지막 날 물음 id
  title: string;
  itemNames: string | null;
};

export type Letter = MoneyLetter | MonthLetter;

// 사람이 손으로 적은 이름이라 '농협'과 '농협은행', 띄어쓰기 차이는 같은 통장으로 본다
function bankKey(institution: string) {
  return institution.replace(/\s+/g, "").replace(/은행$/, "");
}

export function isCardName(institution: string) {
  return institution.replace(/\s+/g, "").endsWith("카드");
}

// 세금과 카드값은 늦으면 손해가 커서 앞에 둔다
function isUrgent(q: LetterQuestion) {
  return groupOf(q.kind) === "tax" || q.kind === "card";
}

// 물음들을 편지로 묶는다. 카드값은 어느 통장에서 나가는지 앱이 모르니 늘 따로 한 통.
export function groupLetters(
  questions: LetterQuestion[],
  accountTitle: (institution: string) => string,
): MoneyLetter[] {
  const groups = new Map<string, LetterQuestion[]>();
  for (const q of questions) {
    const bank = bankKey(q.institution);
    const key = q.kind === "card" || !bank ? q.id : `${q.d0}|${bank}`;
    groups.set(key, [...(groups.get(key) ?? []), q]);
  }
  return [...groups.values()]
    .map((list): MoneyLetter => {
      const sorted = [...list].sort((a, b) => Number(isUrgent(b)) - Number(isUrgent(a)));
      const first = sorted[0];
      return {
        type: "money",
        key: first.id,
        d0: first.d0,
        // 한 건뿐이면 편지 이름은 그 돈의 이름
        title: sorted.length > 1 ? accountTitle(first.institution) : first.name,
        questions: sorted,
      };
    })
    .sort(
      (a, b) =>
        Number(b.questions.some(isUrgent)) - Number(a.questions.some(isUrgent)) ||
        a.d0.localeCompare(b.d0),
    );
}

export const questionIds = (letter: Letter) =>
  letter.type === "month" ? [letter.key] : letter.questions.map((q) => q.id);

// 오늘 이미 보여 드린 편지 (휴대폰에만 적어 둔다: 회차 id와 몇 통인지. 이름·은행은 적지 않는다)
export type Dealt = { date: string; ids: string[]; count: number };

export function parseDealt(raw: string, today: string): Dealt {
  try {
    const d = JSON.parse(raw) as Dealt;
    if (d.date === today && Array.isArray(d.ids) && typeof d.count === "number") return d;
  } catch {
    // 처음이거나 못 읽으면 오늘 보여 드린 것이 없는 것으로 본다
  }
  return { date: today, ids: [], count: 0 };
}

// 오늘 보여 드릴 편지와 내일로 미룰 편지. 다시 열어도 오늘 보여 드린 편지는 그대로 남고,
// 다 답하셨다고 바로 새 편지가 생기지 않는다.
export function dealLetters(letters: Letter[], dealt: Dealt) {
  const month = letters.filter((l) => l.type === "month");
  const money = letters.filter((l): l is MoneyLetter => l.type === "money");
  const seen = (l: Letter) => questionIds(l).some((id) => dealt.ids.includes(id));
  let room = Math.max(0, LETTERS_A_DAY - month.length - dealt.count);
  const fresh = new Set<Letter>();
  for (const l of money) {
    if (seen(l) || room === 0) continue;
    fresh.add(l);
    room -= 1;
  }
  const now = money.filter((l) => seen(l) || fresh.has(l));
  return {
    now: [...now, ...month] as Letter[],
    later: money.filter((l) => !now.includes(l)) as Letter[],
    dealt: {
      date: dealt.date,
      ids: [...new Set([...dealt.ids, ...now.flatMap(questionIds)])],
      count: dealt.count + fresh.size,
    } satisfies Dealt,
  };
}
