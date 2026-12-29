import { Suspense } from "react";
import { BrandSymbol } from "@/components/brand";
import { createClient } from "@/lib/supabase/server";
import { currentDeviceHash } from "@/lib/elder-device";
import { ConnectForm } from "./connect-form";
import { PushSetup } from "./push-setup";
import { StopSection } from "./stop-section";
import { HelpButton } from "./help-button";
import { ReloadButton } from "./reload-button";
import { FamilyConsent } from "./family-consent";
import {
  accountTitle,
  ELDER_LOADING,
  ELDER_SCREEN_FAILED,
  ELDER_TRY_LATER,
  elderConnected,
  elderHello,
  guardianNoReplyNote,
  guardianNotifiedNote,
  guardianStopNotifiedNote,
  homeProblemLine,
  MONTH_LETTER_TITLE,
  monthProblemHelp,
  monthSenderCheck,
  monthStatusText,
  nextToGoLine,
  NOTICES_FAILED,
  PAUSED_NOTE,
  stoppedNote,
  type Sender,
} from "@/lib/messages";
import { todayKst } from "@/lib/dates";
import { groupLetters, type Letter } from "@/lib/letters";
import { inMonthAskDays, nextAskAfterUnpaid } from "@/lib/schedule";
import { ELDER_NOTE } from "@/components/elder-ui";
import { buildMonthSummary, type MonthData, type MonthSummary } from "@/lib/month-summary";
import { GUARDIAN_NO_REPLY_KIND, GUARDIAN_STOPPED_KIND } from "@/lib/guardian-notice";
import type { DayRow } from "./day-list";
import { Mailbox } from "./mailbox";

// 어르신 화면. 로그인 없이 열리고, 연결된 기기만 자기 화면을 본다 (decisions D17·D18).
export default function ElderHome({ searchParams }: PageProps<"/a">) {
  return (
    <Suspense
      fallback={
        <Page>
          <p>{ELDER_LOADING}</p>
        </Page>
      }
    >
      {searchParams.then(({ connected }) => (
        <ElderContent justConnected={connected === "1"} />
      ))}
    </Suspense>
  );
}

// 우편함이 나오기 전의 화면들(연결, 가족 모드 동의, 멈춤, 오류)
function Page({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 py-6 text-xl">
      {/* 홈 화면 아이콘과 같은 심볼: 같은 앱인 줄 알아보시게 */}
      <h1 className="flex items-center gap-3 text-3xl font-bold">
        <BrandSymbol size={40} />
        통장안부
      </h1>
      {children}
    </main>
  );
}

async function ElderContent({ justConnected }: { justConnected: boolean }) {
  const deviceHash = await currentDeviceHash();
  let callName: string | null = null;
  let status = "active";
  let sender: Sender = { label: null, family: false };
  let familyOk = true;
  let stoppedBy: string | null = null;

  // DB 함수 여섯 개를 한꺼번에 부른다 (12/23 데이터 길 점검: 차례로 부르면 기다림이 여섯 번).
  // 연결 안 된 기기에는 모두 빈 답을 주니 먼저 불러도 안전하다.
  const supabase = await createClient();
  const arg = { p_token_hash: deviceHash ?? "" };
  // Promise.all이 곧바로 여섯 요청을 보낸다 (Supabase 요청은 기다릴 때 나가기 때문)
  const all = deviceHash
    ? Promise.all([
        supabase.rpc("elder_me", arg),
        supabase.rpc("elder_notices", arg),
        supabase.rpc("elder_today", arg),
        supabase.rpc("elder_sender_suspended", arg),
        supabase.rpc("elder_month_check", arg),
        supabase.rpc("elder_month", arg),
      ])
    : null;
  const results = all ? await all : null;

  if (results) {
    const { data, error } = results[0];
    if (error) {
      // 오류 코드는 어르신께 보이지 않는다 (G6)
      console.error("elder_me failed", error.code, error.message);
      return (
        <Page>
          <div role="alert" className="text-2xl font-medium">
            <p>{ELDER_SCREEN_FAILED}</p>
            <p>{ELDER_TRY_LATER}</p>
          </div>
          <ReloadButton />
          {/* 화면을 못 불러와도 도움을 청하실 길은 남긴다 (4-1 안전 먼저, 12/29) */}
          <div className="mt-10">
            <HelpButton sender={sender} />
          </div>
        </Page>
      );
    }
    callName = data?.[0]?.call_name ?? null;
    status = data?.[0]?.status ?? "active";
    sender = {
      label: data?.[0]?.sender_label ?? null,
      family: data?.[0]?.family === true,
    };
    familyOk = data?.[0]?.family_ok !== false;
    stoppedBy = data?.[0]?.stopped_by ?? null;
  }

  // 연결 안 된 기기(처음, 끊김, 모르는 기기)는 코드를 넣는다
  if (!callName)
    return (
      <Page>
        <ConnectForm />
      </Page>
    );

  // 가족 모드: 자녀가 같이 본다는 것에 괜찮다고 하시기 전에는 물음 없이 이것만 (D35 2단계, D13)
  if (sender.family && !familyOk) {
    return (
      <Page>
        <TopLine justConnected={justConnected} callName={callName} />
        <FamilyConsent sender={sender} />
        {/* 동의 전이라도 도움 요청은 하실 수 있게 아래에 작게 (4-1 안전 먼저, 12/23 UX 검토) */}
        <div className="mt-10">
          <HelpButton sender={sender} />
        </div>
      </Page>
    );
  }

  // 정해 두신 지정인께 연락드린 일 (S14·S15·S17, 몰래 알리지 않기 D13). 기기 열쇠가 맞을 때만.
  const [
    ,
    { data: noticeRows, error: noticeError },
    { data: rows, error: todayError },
    { data: senderSuspended },
    { data: monthRows, error: monthAskError },
    { data: monthData, error: monthError },
  ] = results!;
  // 못 불러온 것을 '없음'으로 보이지 않는다 (12/29). 원인은 서버 기록에서 찾는다.
  for (const [fn, e] of [
    ["elder_notices", noticeError],
    ["elder_today", todayError],
    ["elder_month_check", monthAskError],
  ] as const) {
    if (e) console.error(`${fn} failed`, e.code, e.message);
  }
  const noticeList = (noticeRows ?? []) as {
    guardian_name: string;
    kind: string;
    d0: string | null;
    item_name: string | null;
  }[];
  // 아예 멈추셨다고 알려 드린 분들 (S14). 한 문장에 모아서, 멈춘 화면에만
  const stopNotified = [
    ...new Set(
      noticeList
        .filter((n) => n.kind === GUARDIAN_STOPPED_KIND)
        .map((n) => n.guardian_name),
    ),
  ];
  // 일마다 한 줄 (같은 분께 두 일로 연락드렸으면 두 줄). 돈 일이면 무슨 일인지까지 (S17)
  const notices = [
    ...new Set(
      noticeList
        .filter((n) => n.kind !== GUARDIAN_STOPPED_KIND)
        .map((n) =>
          // 답이 없어서 부탁드린 일(S18)은 항목·날짜 없이
          n.kind === GUARDIAN_NO_REPLY_KIND
            ? guardianNoReplyNote(n.guardian_name)
            : guardianNotifiedNote(
                n.guardian_name,
                n.d0 ? { d0: n.d0, itemName: n.item_name } : null,
              ),
        ),
    ),
  ];
  // 우편함 화면에는 무슨 돈인지 빼고 (D38). 이름은 '돈 나가는 날'에서 보신다
  const homeNotices = [
    ...new Set(
      noticeList
        .filter((n) => n.kind !== GUARDIAN_STOPPED_KIND)
        .map((n) =>
          n.kind === GUARDIAN_NO_REPLY_KIND
            ? guardianNoReplyNote(n.guardian_name)
            : guardianNotifiedNote(n.guardian_name),
        ),
    ),
    ...(noticeError ? [NOTICES_FAILED] : []),
  ];

  // 아예 멈추셨으면 안내만 (S14). 물음·버튼은 보이지 않는다. 다시 시작은 발신인이 한다.
  if (status === "stopped") {
    return (
      <Page>
        <TopLine justConnected={justConnected} callName={callName} />
        <p data-testid="stopped-note" className={ELDER_NOTE}>
          {stoppedNote(sender, stoppedBy)}
        </p>
        {stopNotified.length > 0 && (
          <p data-testid="guardian-notice" className={ELDER_NOTE}>
            {guardianStopNotifiedNote(stopNotified)}
          </p>
        )}
        {noticeError && <p className={ELDER_NOTE}>{NOTICES_FAILED}</p>}
        {/* 멈추셔도 도움 요청은 하실 수 있게 둔다 (S15, 안전) [가정] */}
        <HelpButton sender={sender} />
      </Page>
    );
  }

  // 보낸 물음 중 아직 답하지 않은 것 (S12). 기기 열쇠가 맞을 때만 DB 함수가 돌려준다.
  // S23: 발신인이 정지됐으면 편지 없는 날처럼 보인다 (12/22 UX 검토). 답을 받아 볼 사람이 없어서.
  // '도와주세요'는 그대로 둔다 (안전).
  // 답할 수 있는 물음: 아직 답이 없거나, '안 나갔어요' 뒤에 다시 여쭌 것 (S16)
  const suspended = senderSuspended === true;
  const pending = suspended
    ? []
    : ((rows ?? []) as TodayRow[])
        .filter((q) => q.answerable)
        .sort((a, b) => a.d0.localeCompare(b.d0));
  const today = todayKst();
  // S20 마지막 날 물음 (마지막 날부터 3일, 아직 답하지 않으셨을 때만). 늘 맨 끝.
  const monthCheck = suspended
    ? undefined
    : ((monthRows ?? []) as MonthCheckRow[]).find((m) => m.answer === null);
  // 같은 날 같은 통장에서 나간 돈은 편지 한 통으로 (12/28 사용자 결정)
  const letters: Letter[] = groupLetters(
    pending.map((q) => ({
      id: q.occurrence_id,
      name: q.item_name,
      institution: q.institution ?? "",
      kind: q.item_kind,
      d0: q.d0,
      askAgainDate: nextAskAfterUnpaid(q.d0, today),
    })),
    accountTitle,
  );
  if (monthCheck) {
    letters.push({
      type: "month",
      key: monthCheck.check_id,
      title: MONTH_LETTER_TITLE,
      itemNames: monthCheck.item_names,
    });
  }

  if (monthError) {
    console.error("elder_month failed", monthError.code, monthError.message);
  }
  const summary =
    !monthError && monthData
      ? buildMonthSummary(monthData as MonthData, today)
      : null;
  const paused = status === "paused_month";

  return (
    <Mailbox
      callName={callName}
      today={today}
      // 맨 위 한 줄은 연결 직후의 '연결됐어요'만 (누른 결과가 바로 보이게 G2)
      greeting={justConnected ? elderConnected(callName) : null}
      letters={letters}
      rows={dayRows(summary, pending, sender)}
      // 쉬는 달이면 그 말부터: '다음은 12월 30일'이 먼저 나오면 편지가 또 올 것 같다 (12/28 UX 검토)
      restLines={[
        ...(paused ? [PAUSED_NOTE] : []),
        ...(summary && problemCount(summary) > 0
          ? [homeProblemLine(problemCount(summary)), monthProblemHelp(sender)]
          : []),
        ...(summary?.next ? [nextToGoLine(summary.next.d0)] : []),
      ]}
      nextLine={summary?.next ? nextToGoLine(summary.next.d0) : null}
      sender={sender}
      skipReason={sender.family}
      // 마지막 날 물음은 답하실 수 있는 날에만 실패를 알린다 (다른 날에는 원래 없다)
      failed={!suspended && (!!todayError || (!!monthAskError && inMonthAskDays(today)))}
      notes={paused && letters.length > 0 ? [PAUSED_NOTE, ...homeNotices] : homeNotices}
      dayNotes={notices}
      help={<HelpButton sender={sender} />}
      push={<PushSetup />}
      stop={status === "active" ? <StopSection /> : null}
    />
  );
}

const problemCount = ({ rows }: MonthSummary) =>
  rows.filter((r) => r.status === "unpaid" || r.status === "unknown").length;

// '돈 나가는 날' 목록 한 줄씩. 지금 답하실 수 있는 물음이면 편지와 잇는다.
function dayRows(
  summary: MonthSummary | null,
  pending: TodayRow[],
  sender: Sender,
): DayRow[] {
  const waiting = [...pending];
  const rows: DayRow[] = (summary?.rows ?? []).map((r) => {
    const at = waiting.findIndex((q) => q.d0 === r.d0 && q.item_name === r.name);
    const q = at >= 0 ? waiting.splice(at, 1)[0] : null;
    return {
      d0: r.d0,
      name: r.name,
      institution: q?.institution || null,
      questionId: q?.occurrence_id ?? null,
      status:
        monthStatusText(r.status, r.d0, summary!.today, sender) +
        (r.bySender ? ` (${monthSenderCheck(sender)})` : ""),
      done: r.status === "paid" || r.status === "resolved",
    };
  });
  // 요약에 없는 물음(도중에 지운 항목 등)도 답하실 수 있게 빠뜨리지 않는다
  return [
    ...rows,
    ...waiting.map((q) => ({
      d0: q.d0,
      name: q.item_name,
      institution: q.institution || null,
      questionId: q.occurrence_id,
      status: "",
      done: false,
    })),
  ];
}

type MonthCheckRow = {
  check_id: string;
  answer: string | null;
  item_names: string | null;
};

type TodayRow = {
  occurrence_id: string;
  item_name: string;
  institution: string;
  item_kind: string;
  d0: string;
  greeting: string;
  state: string;
  answerable: boolean;
};

// 맨 위 한 줄: 연결 직후면 '연결됐어요'(누른 결과가 바로 보이게 G2), 아니면 '안녕하세요'. 둘 중 하나만.
function TopLine({
  justConnected,
  callName,
}: {
  justConnected: boolean;
  callName: string;
}) {
  return justConnected ? (
    <p role="status" className="text-2xl font-bold">
      {elderConnected(callName)}
    </p>
  ) : (
    <p className="text-2xl font-bold">{elderHello(callName)}</p>
  );
}
