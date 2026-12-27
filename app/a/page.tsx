import { Suspense } from "react";
import { BrandSymbol } from "@/components/brand";
import { createClient } from "@/lib/supabase/server";
import { currentDeviceHash } from "@/lib/elder-device";
import { ConnectForm } from "./connect-form";
import { PushSetup } from "./push-setup";
import { QuestionQueue, type QueueQuestion } from "./question-queue";
import { StopSection } from "./stop-section";
import { HelpButton } from "./help-button";
import { FamilyConsent } from "./family-consent";
import {
  ALL_ANSWERED,
  ANSWER_LINE,
  askLine,
  ELDER_LOADING,
  ELDER_TRY_LATER,
  elderConnected,
  elderHello,
  guardianNoReplyNote,
  guardianNotifiedNote,
  MONTH_END_GREETING,
  monthEndQuestion,
  guardianStopNotifiedNote,
  NOTHING_TO_ASK,
  PAUSED_NOTE,
  QUESTIONS_LOAD_FAILED,
  stoppedNote,
  type Sender,
} from "@/lib/messages";
import { formatKoreanMonthDay, todayKst } from "@/lib/dates";
import { nextAskAfterUnpaid } from "@/lib/schedule";
import { ELDER_NOTE } from "@/components/elder-ui";
import { buildMonthSummary, type MonthData } from "@/lib/month-summary";
import { MonthSummaryView } from "./month-summary";
import {
  GUARDIAN_NO_REPLY_KIND,
  GUARDIAN_STOPPED_KIND,
} from "@/lib/guardian-notice";

// 어르신 화면. 로그인 없이 열리고, 연결된 기기만 자기 화면을 본다 (decisions D17·D18).
export default function ElderHome({ searchParams }: PageProps<"/a">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 p-6 text-xl">
      {/* 홈 화면 아이콘과 같은 심볼: 같은 앱인 줄 알아보시게 */}
      <h1 className="flex items-center gap-3 text-3xl font-bold">
        <BrandSymbol size={40} />
        통장안부
      </h1>
      <Suspense fallback={<p>{ELDER_LOADING}</p>}>
        {searchParams.then(({ connected }) => (
          <ElderContent justConnected={connected === "1"} />
        ))}
      </Suspense>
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

  // DB 함수 다섯 개를 한꺼번에 부른다 (12/23 데이터 길 점검: 차례로 부르면 기다림이 다섯 번).
  // 연결 안 된 기기에는 모두 빈 답을 주니 먼저 불러도 안전하다.
  const supabase = await createClient();
  const arg = { p_token_hash: deviceHash ?? "" };
  // Promise.all이 곧바로 다섯 요청을 보낸다 (Supabase 요청은 기다릴 때 나가기 때문)
  const all = deviceHash
    ? Promise.all([
        supabase.rpc("elder_me", arg),
        supabase.rpc("elder_notices", arg),
        supabase.rpc("elder_today", arg),
        supabase.rpc("elder_sender_suspended", arg),
        supabase.rpc("elder_month_check", arg),
      ])
    : null;
  const results = all ? await all : null;

  if (results) {
    const { data, error } = results[0];
    if (error) {
      // 오류 코드는 어르신께 보이지 않는다 (G6)
      console.error("elder_me failed", error.code, error.message);
      return (
        <p role="alert" className="text-2xl font-medium">
          {ELDER_TRY_LATER}
        </p>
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
  if (!callName) return <ConnectForm />;

  // 가족 모드: 자녀가 같이 본다는 것에 괜찮다고 하시기 전에는 물음 없이 이것만 (D35 2단계, D13)
  if (sender.family && !familyOk) {
    return (
      <section className="flex flex-col gap-5">
        <TopLine justConnected={justConnected} callName={callName} />
        <FamilyConsent sender={sender} />
        {/* 동의 전이라도 도움 요청은 하실 수 있게 아래에 작게 (4-1 안전 먼저, 12/23 UX 검토) */}
        <div className="mt-10 flex flex-col gap-6 border-t-2 pt-8">
          <HelpButton sender={sender} />
        </div>
      </section>
    );
  }

  // 정해 두신 지정인께 연락드린 일 (S14·S15·S17, 몰래 알리지 않기 D13). 기기 열쇠가 맞을 때만.
  const [
    ,
    { data: noticeRows },
    { data: rows, error: todayError },
    { data: senderSuspended },
    { data: monthRows },
  ] = results!;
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

  // 아예 멈추셨으면 안내만 (S14). 물음·버튼은 보이지 않는다. 다시 시작은 발신인이 한다.
  if (status === "stopped") {
    return (
      <section className="flex flex-col gap-5">
        <TopLine justConnected={justConnected} callName={callName} />
        <p data-testid="stopped-note" className={ELDER_NOTE}>
          {stoppedNote(sender, stoppedBy)}
        </p>
        {stopNotified.length > 0 && (
          <p data-testid="guardian-notice" className={ELDER_NOTE}>
            {guardianStopNotifiedNote(stopNotified)}
          </p>
        )}
        {/* 멈추셔도 도움 요청은 하실 수 있게 둔다 (S15, 안전) [가정] */}
        <HelpButton sender={sender} />
      </section>
    );
  }

  // 보낸 물음 중 아직 답하지 않은 것 (S12). 기기 열쇠가 맞을 때만 DB 함수가 돌려준다.
  // S23: 발신인이 정지됐으면 물음 없는 날처럼 보인다 (12/22 UX 검토). 답을 받아 볼 사람이 없어서.
  // '도와주세요'는 그대로 둔다 (안전).
  const questions =
    senderSuspended === true
      ? []
      : ((rows ?? []) as TodayRow[]).sort((a, b) => a.d0.localeCompare(b.d0));
  // 답할 수 있는 물음: 아직 답이 없거나, '아직 안 냈어요' 뒤에 다시 여쭌 것 (S16)
  const pending = questions.filter((q) => q.answerable);
  const today = todayKst();
  // S20 마지막 날 물음 (마지막 날부터 3일, 아직 답하지 않으셨을 때만). 늘 맨 끝.
  const monthCheck =
    senderSuspended === true
      ? undefined
      : ((monthRows ?? []) as MonthCheckRow[]).find((m) => m.answer === null);
  const queue: QueueQuestion[] = pending.map((q) => {
    return {
      type: "occurrence" as const,
      occurrenceId: q.occurrence_id,
      // [2] 항목마다 한 줄 (보낸 문자와 같은 틀)
      question: askLine(
        {
          name: q.item_name,
          institution: q.institution,
          d0: q.d0,
          kind: q.item_kind,
        },
        today,
      ),
      itemLabel: `${formatKoreanMonthDay(q.d0)} ${q.item_name}`,
      askAgainDate: nextAskAfterUnpaid(q.d0, today),
    };
  });
  if (monthCheck) {
    queue.push({
      type: "month",
      checkId: monthCheck.check_id,
      question: monthEndQuestion(monthCheck.item_names),
      sender,
    });
  }

  return (
    <section className="flex flex-col gap-5">
      {/* 맨 위 인사는 한 줄만 (12/24 사용자 화면 확인·UX 검토): 연결 직후 '연결됐어요',
          물음이 있는 날은 방금 누른 알림의 첫 줄 그대로, 나머지는 '안녕하세요' */}
      {queue.length > 0 && !todayError && !justConnected ? (
        <p className="text-2xl font-bold leading-snug">
          {pending[0]?.greeting ?? MONTH_END_GREETING}
        </p>
      ) : (
        <TopLine justConnected={justConnected} callName={callName} />
      )}
      {notices.map((note) => (
        <p key={note} data-testid="guardian-notice" className={ELDER_NOTE}>
          {note}
        </p>
      ))}
      {status === "paused_month" && (
        <p data-testid="paused-note" className={ELDER_NOTE}>
          {PAUSED_NOTE}
        </p>
      )}
      {todayError ? (
        <p role="alert" className="text-2xl font-medium">
          {QUESTIONS_LOAD_FAILED}
        </p>
      ) : queue.length > 0 ? (
        <>
          {/* 연결 직후에만 안부 한 줄을 여기에 (맨 위는 '연결됐어요') */}
          {justConnected && (
            <p className="text-2xl leading-snug">
              {pending[0]?.greeting ?? MONTH_END_GREETING}
            </p>
          )}
          <p className="text-xl font-medium">{ANSWER_LINE}</p>
          <QuestionQueue questions={queue} skipReason={sender.family} />
        </>
      ) : (
        // 물음이 없는 날: 이번 달 요약 (D34). 못 불러오면 예전 한 줄.
        <MonthOrFallback
          deviceHash={deviceHash!}
          today={today}
          sender={sender}
          fallback={
            questions.length > 0 ||
            (senderSuspended !== true && monthRows?.length)
              ? ALL_ANSWERED
              : NOTHING_TO_ASK
          }
        />
      )}
      {/* 답 버튼과 떨어뜨려 잘못 누르지 않게 (B 묶음). 누르면 바로 알린다 (S15). */}
      <div className="mt-10 flex flex-col gap-6 border-t-2 pt-8">
        <HelpButton sender={sender} />
        <PushSetup />
        {status === "active" && <StopSection />}
      </div>
    </section>
  );
}

async function MonthOrFallback({
  deviceHash,
  today,
  sender,
  fallback,
}: {
  deviceHash: string;
  today: string;
  sender: Sender;
  fallback: string;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("elder_month", {
    p_token_hash: deviceHash,
  });
  if (error) console.error("elder_month failed", error.code, error.message);
  const summary =
    !error && data ? buildMonthSummary(data as MonthData, today, sender) : null;
  if (!summary) return <p className={ELDER_NOTE}>{fallback}</p>;
  return <MonthSummaryView summary={summary} sender={sender} />;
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
