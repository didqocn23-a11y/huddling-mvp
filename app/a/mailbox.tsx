"use client";

import Image from "next/image";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Check, ELDER_MAIN, ELDER_OTHER, tapFeedback } from "@/components/elder-ui";
import { groupOf } from "@/lib/item-kinds";
import {
  dealLetters,
  parseDealt,
  questionIds,
  type Letter,
  type LetterQuestion,
} from "@/lib/letters";
import {
  ANSWER_BUTTONS,
  ANSWER_SENDING,
  DAYS_BUTTON,
  ELDER_TRY_LATER,
  ENVELOPE_ASK,
  envelopeTo,
  LETTER_ANSWERED,
  LETTER_CAN_CLOSE,
  LETTER_CLOSE,
  LETTER_FROM,
  LETTER_NEXT,
  LETTER_NEXT_ITEM,
  LETTER_OPEN,
  LETTER_REASONS,
  LETTERS_DONE,
  LETTERS_DONE_FOR_NOW,
  LETTERS_FAILED,
  LETTERS_MAYBE_MORE,
  LETTERS_MORE,
  LETTERS_NONE,
  letterAskAgain,
  letterCountLeft,
  lettersHeadline,
  lettersLater,
  MONTH_END_BUTTONS,
  monthEndThanks,
  RELOAD_BUTTON,
  UNDO_BUTTON,
  type AnswerKind,
  type MonthAnswer,
  type ReasonCode,
  type Sender,
} from "@/lib/messages";
import { useAction } from "@/lib/use-action";
import { answerMonthCheck, answerQuestion, undoAnswer, undoMonthAnswer } from "./actions";
import { DayList, type DayRow } from "./day-list";
import { playMotion, takeSnapshot, type Envelope, type Snapshot } from "./letter-motion";
import { LetterPages, type Answered } from "./letter-pages";

// 어르신 화면의 우편함 (12/28 사용자가 정한 시안). 화면은 셋뿐이다.
// 우편함(편지가 왔는지) → 편지(한 번에 하나씩 묻기) / 돈 나가는 날(날짜별 목록).
// 답은 서버가 받은 뒤에만 '✓'로 바뀐다 (거짓 안심 금지, 3-6). 휴대폰의 뒤로 가기도 화면의 버튼과 같은 일을 한다.

type View = { p: "home" } | { p: "days" } | { p: "letter"; q: string };
type HistoryEntry = View & { depth: number };

const DEALT_KEY = "tongjang-letters";
const PRESS_MS = 500; // 누른 버튼의 ✓를 보실 시간
const LOCK_AFTER_CHANGE = 700; // 화면이 바뀐 직후의 누름은 받지 않는다 (떨리는 손, 12/16 UX 검토) [가정]

const HOME: View = { p: "home" };
const noSubscribe = () => () => {};
const readDealt = () => {
  try {
    return localStorage.getItem(DEALT_KEY) ?? "";
  } catch {
    return "";
  }
};

function historyEntry(state: unknown): HistoryEntry | null {
  return (state as { elder?: HistoryEntry } | null)?.elder ?? null;
}
function withEntry(entry: HistoryEntry | null) {
  return { ...(window.history.state ?? {}), elder: entry };
}

const showError = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

const toneOf = (kind: string) =>
  groupOf(kind) === "tax" || groupOf(kind) === "telecom" || groupOf(kind) === "credit"
    ? "el-blue"
    : "el-green";
const letterTone = (letter: Letter) =>
  letter.type === "month" ? "el-green" : toneOf(letter.questions[0].kind);
const envelopeImage = (letter: Letter) =>
  letterTone(letter) === "el-blue" ? "/letter/env-tax.webp" : "/letter/env-fee.webp";

// 이름이 길면 봉투·명패를 넘지 않게 글씨를 줄인다 (편지를 열면 큰 글씨로 다시 나온다)
const fit = (text: string, size: number, room: number) =>
  `${Math.max(4, Math.min(size, room / Math.max(1, text.length))).toFixed(2)}cqw`;

export function Mailbox({
  callName,
  today,
  greeting,
  letters,
  rows,
  restLines,
  nextLine,
  sender,
  skipReason,
  failed,
  notes,
  dayNotes,
  help,
  push,
  stop,
}: {
  callName: string;
  today: string;
  greeting: string | null; // 연결 직후의 '연결됐어요'
  letters: Letter[];
  rows: DayRow[];
  restLines: string[]; // 편지가 없는 날 우편함 아래에 보일 글 (이번 달 요약, D34)
  nextLine: string | null; // 다 답하신 뒤에 보일 다음 나갈 돈
  sender: Sender;
  skipReason: boolean; // 가족 모드: 까닭을 묻지 않는다 (D35 2단계)
  failed: boolean; // 편지를 못 불러온 것이 있다. 불러온 편지는 먼저 답하시게 한다
  notes: string[]; // 지정인께 연락드린 일, 이번 달 쉼 (돈 이름 없이)
  dayNotes: string[]; // 같은 일을 무슨 돈인지까지. '돈 나가는 날'에만 보인다
  help: ReactNode;
  push: ReactNode;
  stop: ReactNode;
}) {
  const [view, setView] = useState<View>(HOME);
  const [answers, setAnswers] = useState<Record<string, Answered>>({});
  const [reasonFor, setReasonFor] = useState<string | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const { busy, error, run, clearError } = useAction();

  // 하루 세 통까지 먼저
  const stored = useSyncExternalStore<string | null>(noSubscribe, readDealt, () => null);
  const dealt = useMemo(() => {
    const before = parseDealt(stored ?? "", today);
    return dealLetters(
      letters,
      more ? { ...before, ids: letters.flatMap(questionIds) } : before,
    );
  }, [letters, stored, today, more]);
  useEffect(() => {
    if (stored === null) return; // 아직 휴대폰에 적힌 것을 읽기 전 (덮어쓰지 않게)
    try {
      localStorage.setItem(DEALT_KEY, JSON.stringify(dealt.dealt));
    } catch {
      // 못 적어도 답하시는 데는 지장이 없다 (다시 열면 나머지 편지가 바로 보일 뿐)
    }
  }, [dealt, stored]);

  const { now, later } = dealt;
  const letterOf = (id: string) => letters.find((l) => questionIds(l).includes(id));
  const leftIn = (l: Letter) => questionIds(l).filter((id) => !answers[id]);
  const openLetters = now.filter((l) => leftIn(l).length > 0);
  const allLeft = now.flatMap(leftIn);

  // ---------- 화면 바꾸기 ----------
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const lockedUntil = useRef(0);
  const homeScroll = useRef(0);
  const change = useRef<{ snap: Snapshot | null; from: View; closed: Envelope | null; stay: boolean } | null>(null);
  const stopMotion = useRef<(() => void) | null>(null);
  const locked = () => busy || pressed !== null || performance.now() < lockedUntil.current;
  const lock = (ms: number) => {
    lockedUntil.current = performance.now() + ms;
  };
  useEffect(() => {
    lock(PRESS_MS); // 알림을 누르던 손가락이 새 화면에 닿는 것을 막는다
  }, []);

  function envelopeFace(l: Letter, answered: boolean): Envelope {
    // 봉투에는 돈·은행 이름을 쓰지 않는다: 큰 글씨는 옆 사람에게도 보인다 (12/29 사용자, D38)
    const title = envelopeTo(callName);
    const ids = questionIds(l);
    const left = leftIn(l).length;
    let sub: string;
    if (answered) sub = LETTER_ANSWERED;
    else if (left < ids.length) sub = letterCountLeft(left);
    else sub = ENVELOPE_ASK;
    return {
      tone: letterTone(l),
      image: envelopeImage(l),
      from: LETTER_FROM,
      title,
      titleFit: fit(title, 6.7, 60),
      sub,
    };
  }

  function moveTo(next: View, animate = true) {
    stopMotion.current?.();
    const between =
      (view.p !== "letter" && next.p === "letter") || (view.p === "letter" && next.p === "home");
    const closing = view.p === "letter" ? letterOf(view.q) : undefined;
    change.current = {
      snap:
        animate && between && root.current && stage.current
          ? takeSnapshot(root.current, stage.current)
          : null,
      from: view,
      closed: closing ? envelopeFace(closing, leftIn(closing).length === 0) : null,
      stay: !!closing && openLetters[0] === closing,
    };
    setReasonFor(null);
    setPressed(null);
    clearError();
    setView(next);
    lock(LOCK_AFTER_CHANGE);
  }

  // 화면이 바뀐 바로 뒤: 맨 위로 올리고, 봉투와 종이를 움직이고, 읽어 주는 자리를 제목으로 옮긴다
  useLayoutEffect(() => {
    const c = change.current;
    if (!c || !root.current || !stage.current) return;
    change.current = null;
    window.scrollTo(0, view.p === "home" ? homeScroll.current : 0);
    root.current.querySelector<HTMLElement>("[data-head]")?.focus({ preventScroll: true });
    if (!c.snap) return;
    const opened = view.p === "letter" ? letterOf(view.q) : undefined;
    const envelope = opened ? envelopeFace(opened, false) : c.closed;
    if (!envelope) return;
    const motion = playMotion(
      root.current,
      stage.current,
      c.snap,
      opened ? "open" : "close",
      envelope,
      c.stay,
    );
    if (!motion) return;
    stopMotion.current = motion.stop;
    lock(motion.lockMs);
  });
  useEffect(() => () => stopMotion.current?.(), []);

  // 화면을 열 때마다 휴대폰 기록에 한 칸을 쌓아, 뒤로 가기가 앱을 닫지 않고 앞 화면으로 가게 한다
  function open(next: View) {
    if (view.p === "home") homeScroll.current = window.scrollY;
    const depth = (historyEntry(window.history.state)?.depth ?? 0) + 1;
    window.history.pushState(withEntry({ ...next, depth }), "");
    moveTo(next);
  }
  function goHome() {
    homeScroll.current = 0;
    const depth = historyEntry(window.history.state)?.depth ?? 0;
    if (depth > 0) window.history.go(-depth);
    else moveTo(HOME);
  }

  const onPop = useRef<(e: PopStateEvent) => void>(() => {});
  useEffect(() => {
    onPop.current = (e) => {
      const entry = historyEntry(e.state);
      // 까닭을 고르시던 중의 뒤로 가기는 물음으로만 돌아간다
      if (view.p === "letter" && reasonFor && !busy) {
        window.history.pushState(withEntry({ ...view, depth: (entry?.depth ?? 0) + 1 }), "");
        setReasonFor(null);
        lock(LOCK_AFTER_CHANGE);
        return;
      }
      const next: View =
        entry?.p === "letter" && letterOf(entry.q)
          ? { p: "letter", q: entry.q }
          : entry?.p === "days"
            ? { p: "days" }
            : HOME;
      // 손가락으로 밀어 뒤로 가면 휴대폰이 이미 움직임을 보여 준다
      const swiped = (e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition;
      moveTo(next, !swiped);
    };
  });
  useEffect(() => {
    const listener = (e: PopStateEvent) => onPop.current(e);
    window.addEventListener("popstate", listener);
    // 편지를 보다가 새로고침하셨으면 우편함부터. 쌓인 기록도 걷어 낸다
    const depth = historyEntry(window.history.state)?.depth ?? 0;
    if (depth > 0) window.history.go(-depth);
    return () => window.removeEventListener("popstate", listener);
  }, []);

  // ---------- 답하기 ----------
  async function save(id: string, key: string, action: () => ReturnType<typeof answerQuestion>, done: Answered) {
    if (locked()) return false;
    tapFeedback();
    setPressed(key);
    const [result] = await Promise.all([
      run(action),
      new Promise((ok) => setTimeout(ok, PRESS_MS)),
    ]);
    setPressed(null);
    if (result.status !== "ok") return false;
    setAnswers((a) => ({ ...a, [id]: done }));
    setReasonFor(null);
    lock(LOCK_AFTER_CHANGE);
    window.scrollTo(0, 0);
    return true;
  }

  function answerMoney(q: LetterQuestion, kind: AnswerKind, reason: ReasonCode | null, key: string) {
    const label = ANSWER_BUTTONS.find((b) => b.kind === kind)?.label ?? "";
    return save(q.id, key, () => answerQuestion(q.id, kind, reason), {
      label,
      done: kind === "paid",
      note: kind === "paid" ? null : letterAskAgain(q.askAgainDate),
    });
  }

  // 까닭을 고르시다 '편지 닫기'를 누르셔도 '안 나갔어요'는 잃지 않는다: 까닭 없이 적고 닫는다 (12/28 UX 검토)
  async function closeLetter() {
    if (locked()) return;
    const q =
      reasonFor && letters.flatMap((l) => (l.type === "money" ? l.questions : [])).find((x) => x.id === reasonFor);
    if (q && !(await answerMoney(q, "unpaid", null, `${q.id}:close`))) return;
    goHome();
  }

  async function undo(id: string, month: boolean) {
    if (locked()) return;
    tapFeedback();
    const result = await run(() => (month ? undoMonthAnswer(id) : undoAnswer(id)));
    if (result.status !== "ok") return;
    setAnswers((a) => {
      const rest = { ...a };
      delete rest[id];
      return rest;
    });
    lock(LOCK_AFTER_CHANGE);
    window.scrollTo(0, 0);
  }

  function setPage(q: string) {
    setView({ p: "letter", q });
    setReasonFor(null);
    clearError();
    const entry = historyEntry(window.history.state);
    if (entry) window.history.replaceState(withEntry({ ...entry, p: "letter", q }), "");
  }

  // 같은 편지에 남은 물음 → 뒤에 온 편지 → 앞의 편지
  function nextOf(id: string) {
    const letter = letterOf(id);
    const same = letter && leftIn(letter)[0];
    if (same) return same;
    const order = now.flatMap(questionIds);
    return allLeft.find((x) => order.indexOf(x) > order.indexOf(id)) ?? allLeft[0];
  }

  function openLetter(id: string) {
    if (locked()) return;
    const letter = letterOf(id);
    if (letter && !now.includes(letter)) setMore(true);
    open({ p: "letter", q: id });
  }

  function answerButtons(id: string): ReactNode {
    const letter = letterOf(id)!;
    // 답 버튼 위에 둔다: 아래에 두면 첫 화면에 안 보여 답이 간 줄 아신다 (12/28 UX 검토, 3-6)
    const status = (
      <>
        {busy && (
          <p role="status" className="el-late el-says">
            {ANSWER_SENDING}
          </p>
        )}
        {error && (
          <p role="alert" className="el-says" ref={showError}>
            {error}
          </p>
        )}
      </>
    );
    const button = (key: string, label: string, onClick: () => void, apart = false) => (
      <button
        key={key}
        type="button"
        data-on={pressed === key ? "" : undefined}
        className={`${ELDER_OTHER}${apart ? " el-apart" : ""}`}
        onClick={onClick}
      >
        {pressed === key && <Check />}
        {label}
      </button>
    );

    if (answers[id]) {
      const next = nextOf(id);
      const same = next && questionIds(letter).includes(next);
      return (
        <>
          {status}
          <button
            type="button"
            className={ELDER_MAIN}
            data-testid="letter-next"
            onClick={() => {
              if (locked()) return;
              if (!next) return goHome();
              setPage(next);
              lock(LOCK_AFTER_CHANGE);
              window.scrollTo(0, 0);
            }}
          >
            {!next ? LETTER_CLOSE : same ? LETTER_NEXT_ITEM : LETTER_NEXT}
          </button>
          <button
            type="button"
            className={`${ELDER_OTHER} el-apart`}
            data-testid="undo-button"
            onClick={() => void undo(id, letter.type === "month")}
          >
            {UNDO_BUTTON}
          </button>
        </>
      );
    }

    if (letter.type === "month") {
      return (
        <>
          {status}
          {MONTH_END_BUTTONS.map((b) =>
            button(`${id}:${b.answer}`, b.label, () =>
              void save(id, `${id}:${b.answer}`, () => answerMonthCheck(id, b.answer as MonthAnswer), {
                label: b.label,
                done: false,
                note: monthEndThanks(b.answer, sender),
              }),
            ),
          )}
        </>
      );
    }

    const q = letter.questions.find((x) => x.id === id)!;
    if (reasonFor === id) {
      return (
        <>
          {status}
          {LETTER_REASONS.map((r) => {
            const key = `${id}:unpaid:${r.reason ?? "none"}`;
            return button(key, r.label, () => void answerMoney(q, "unpaid", r.reason, key));
          })}
          {button(
            `${id}:back`,
            UNDO_BUTTON,
            () => {
              if (locked()) return;
              tapFeedback();
              setReasonFor(null);
              clearError();
              lock(LOCK_AFTER_CHANGE);
              window.scrollTo(0, 0);
            },
            true,
          )}
        </>
      );
    }
    return (
      <>
        {status}
        {ANSWER_BUTTONS.map((b) => {
          const key = `${id}:${b.kind}`;
          return button(key, b.label, () => {
            if (b.kind !== "unpaid" || skipReason) return void answerMoney(q, b.kind, null, key);
            if (locked()) return;
            tapFeedback();
            setPressed(key);
            setTimeout(() => {
              setPressed(null);
              setReasonFor(id);
              clearError();
              lock(LOCK_AFTER_CHANGE);
              window.scrollTo(0, 0);
            }, PRESS_MS);
          });
        })}
      </>
    );
  }

  // ---------- 그리기 ----------
  let body: ReactNode;
  const current = view.p === "letter" ? letterOf(view.q) : undefined;
  if (view.p === "letter" && current) {
    body = (
      <>
        <LetterPages
          key={current.key}
          letter={current}
          tone={letterTone(current)}
          today={today}
          callName={callName}
          current={view.q}
          answers={answers}
          reasonFor={reasonFor}
          // 못 불러온 편지가 있으면 '다 하셨어요'라고 하지 않는다 (거짓 안심 금지, 12/29 UX 검토)
          closing={allLeft.length === 0 ? [failed ? "" : LETTERS_DONE, LETTER_CAN_CLOSE] : []}
          showClose={!(answers[view.q] && allLeft.length === 0)}
          onPage={(q) => {
            if (busy || pressed) return;
            setPage(q);
            lock(LOCK_AFTER_CHANGE);
          }}
          onClose={() => void closeLetter()}
          isLocked={locked}
        />
        <div className="el-answers" data-testid="answers">
          {answerButtons(view.q)}
        </div>
        <div className="el-foot">{help}</div>
      </>
    );
  } else if (view.p === "days") {
    body = (
      <>
        <DayList
          rows={rows}
          notes={dayNotes}
          today={today}
          letters={letters}
          answers={answers}
          onBack={() => {
            if (!locked()) window.history.back();
          }}
          onOpen={openLetter}
        />
        <div className="el-foot">{help}</div>
      </>
    );
  } else {
    const [first, ...behind] = openLetters;
    const answeredToday = now.length > 0 || dealt.dealt.count > 0;
    const nothingToShow = failed && !first && later.length === 0;
    const headline = nothingToShow
      ? answeredToday
        ? LETTERS_MAYBE_MORE
        : LETTERS_FAILED
      : first
        ? lettersHeadline(openLetters.length, now.length)
        : later.length > 0
          ? LETTERS_DONE_FOR_NOW
          : answeredToday
            ? LETTERS_DONE
            : LETTERS_NONE;
    const face = first && envelopeFace(first, false);
    const picture = (
      <>
        {/* 배경의 우편함은 꾸밈이라 읽어 주지 않는다 */}
        <Image className="el-mb" src="/letter/mb.webp" alt="" width={983} height={909} priority unoptimized />
        {face && (
          <>
            {behind.length > 0 && (
              <span className="el-back">
                {behind
                  .slice(0, 2)
                  .reverse()
                  .map((l) => (
                    <Image key={l.key} className="el-env" src={envelopeImage(l)} alt="" width={983} height={909} unoptimized />
                  ))}
              </span>
            )}
            <Image className="el-env" src={face.image} alt="" width={983} height={909} priority unoptimized />
            <span className="el-from">{face.from}</span>
            <span className="el-to" style={{ "--fit": face.titleFit } as CSSProperties}>
              {face.title}
              <small>{face.sub}</small>
            </span>
          </>
        )}
        <span className="el-plate" style={{ "--fit": fit(callName, 6.7, 27) } as CSSProperties}>
          {callName}
        </span>
      </>
    );
    const openFirst = () => first && openLetter(leftIn(first)[0]);
    const doneLines = answeredToday ? (nextLine ? [nextLine] : []) : restLines;
    body = (
      <>
        {greeting && (
          <p role="status" className="el-hello" data-testid="greeting">
            {greeting}
          </p>
        )}
        <h1 className="el-title" data-head tabIndex={-1} data-testid="mailbox-headline">
          {headline}
        </h1>
        {!nothingToShow &&
          (face ? (
            <button type="button" className={`el-box ${face.tone}`} aria-label={LETTER_OPEN} onClick={openFirst}>
              {picture}
            </button>
          ) : (
            <div className="el-box">{picture}</div>
          ))}
        <div className="el-act">
          {nothingToShow ? (
            <>
              <p role="alert">{ELDER_TRY_LATER}</p>
              <button type="button" className={ELDER_MAIN} onClick={() => window.location.reload()}>
                {RELOAD_BUTTON}
              </button>
            </>
          ) : first ? (
            <button type="button" className={ELDER_MAIN} data-testid="letter-open" onClick={openFirst}>
              {LETTER_OPEN}
            </button>
          ) : later.length > 0 ? (
            <>
              <p>{lettersLater(later.length)}</p>
              <button
                type="button"
                className={ELDER_OTHER}
                onClick={() => openLetter(questionIds(later[0])[0])}
              >
                {LETTERS_MORE}
              </button>
            </>
          ) : (
            <div data-testid="rest-lines">
              {doneLines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
        </div>
        {/* 처음 연결하신 때는 '알림 받기'가 먼저 */}
        {greeting && push}
        {/* 급할 때 쓰시는 버튼이라 내리지 않아도 보이게 (4-1, 12/29) */}
        <div className="el-foot" data-near="">
          {help}
        </div>
        {!greeting && push}
        {notes.length > 0 && (
          <div className="el-foot">
            {notes.map((note) => (
              <p key={note} data-testid="home-note">
                {note}
              </p>
            ))}
          </div>
        )}
        {rows.length > 0 && (
          <div className="el-foot">
            <button
              type="button"
              className={ELDER_OTHER}
              data-testid="days-open"
              onClick={() => {
                if (!locked()) open({ p: "days" });
              }}
            >
              {DAYS_BUTTON}
            </button>
          </div>
        )}
        {stop && <div className="el-foot">{stop}</div>}
      </>
    );
  }

  return (
    <main className="el-page" ref={root} data-view={view.p}>
      {body}
      <div ref={stage} />
    </main>
  );
}

