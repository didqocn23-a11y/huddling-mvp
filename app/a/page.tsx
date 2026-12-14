import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { currentDeviceHash } from "@/lib/elder-device";
import { ConnectForm } from "./connect-form";
import { PushSetup } from "./push-setup";
import { AnswerItem } from "./answer-item";
import { StopSection } from "./stop-section";
import { HelpButton } from "./help-button";
import {
  ALL_ANSWERED,
  ANSWER_LINE,
  askLine,
  guardianNotifiedNote,
  NOTHING_TO_ASK,
  PAUSED_NOTE,
  stoppedNote,
} from "@/lib/messages";
import { todayKst } from "@/lib/dates";
import { addDays, TIMELINE } from "@/lib/schedule";

// 어르신 화면. 로그인 없이 열리고, 연결된 기기만 자기 화면을 본다 (decisions D17·D18).
export default function ElderHome({ searchParams }: PageProps<"/a">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 p-6 text-xl">
      <h1 className="text-3xl font-bold">통장안부</h1>
      <Suspense fallback={<p>불러오는 중…</p>}>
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
  let senderLabel: string | null = null;

  if (deviceHash) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("elder_me", { p_token_hash: deviceHash });
    if (error) {
      return (
        <p role="alert" className="text-red-700">
          잠시 뒤에 다시 열어 주세요. (오류 코드: {error.code ?? "없음"})
        </p>
      );
    }
    callName = data?.[0]?.call_name ?? null;
    status = data?.[0]?.status ?? "active";
    senderLabel = data?.[0]?.sender_label ?? null;
  }

  // 연결 안 된 기기(처음, 끊김, 모르는 기기)는 코드를 넣는다
  if (!callName) return <ConnectForm />;

  // 아예 멈추셨으면 안내만 (S14). 물음·버튼은 보이지 않는다. 다시 시작은 발신인이 한다.
  if (status === "stopped") {
    return (
      <section className="flex flex-col gap-5">
        <p className="text-2xl font-bold">{callName}님, 안녕하세요.</p>
        <p data-testid="stopped-note" className="rounded-lg bg-gray-100 p-4 text-2xl">
          {stoppedNote(senderLabel)}
        </p>
        {/* 멈추셔도 도움 요청은 하실 수 있게 둔다 (S15, 안전) [가정] */}
        <HelpButton senderLabel={senderLabel} />
      </section>
    );
  }

  // 보낸 물음 중 아직 답하지 않은 것 (S12). 기기 열쇠가 맞을 때만 DB 함수가 돌려준다.
  const supabase = await createClient();
  const { data: rows, error: todayError } = await supabase.rpc("elder_today", {
    p_token_hash: deviceHash,
  });
  const questions = ((rows ?? []) as TodayRow[]).sort((a, b) => a.d0.localeCompare(b.d0));
  // 정해 두신 지정인께 연락드린 일 (S15·S17, 몰래 알리지 않기 D13)
  const { data: noticeRows } = await supabase.rpc("elder_notices", { p_token_hash: deviceHash });
  const notifiedNames = [
    ...new Set(((noticeRows ?? []) as { guardian_name: string }[]).map((n) => n.guardian_name)),
  ];
  // 답할 수 있는 물음: 아직 답이 없거나, '아직 안 냈어요' 뒤에 다시 여쭌 것 (S16)
  const pending = questions.filter((q) => q.answerable);
  const today = todayKst();

  return (
    <section className="flex flex-col gap-5">
      {justConnected && (
        <p
          role="status"
          className="rounded-lg border-2 border-green-700 bg-green-50 p-4 text-2xl font-bold text-green-900"
        >
          {callName}님, 연결됐어요
        </p>
      )}
      <p className="text-2xl font-bold">{callName}님, 안녕하세요.</p>
      {notifiedNames.map((n) => (
        <p key={n} data-testid="guardian-notice" className="rounded-lg bg-blue-50 p-4 text-2xl">
          {guardianNotifiedNote(n)}
        </p>
      ))}
      {status === "paused_month" && (
        <p data-testid="paused-note" className="rounded-lg bg-gray-100 p-4 text-2xl">
          {PAUSED_NOTE}
        </p>
      )}
      {todayError ? (
        <p role="alert" className="text-2xl font-medium text-red-700">
          물음을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.
        </p>
      ) : pending.length > 0 ? (
        <>
          {/* [1] 안부 한 줄: 보낸 문자의 첫 줄 */}
          <p className="text-2xl leading-snug">{pending[0].greeting}</p>
          <p className="text-lg text-gray-600">{ANSWER_LINE}</p>
          {pending.map((q) => {
            const askAgain = addDays(q.d0, TIMELINE.askAgain);
            return (
              <AnswerItem
                key={q.occurrence_id}
                occurrenceId={q.occurrence_id}
                // [2] 항목마다 한 줄 (보낸 문자와 같은 틀)
                question={askLine({
                  name: q.item_name,
                  institution: q.institution,
                  d0: q.d0,
                  kind: q.item_kind,
                }, today)}
                askAgainDate={askAgain > today ? askAgain : null}
              />
            );
          })}
        </>
      ) : (
        <p className="rounded-lg bg-gray-100 p-4 text-2xl">
          {questions.length > 0 ? ALL_ANSWERED : NOTHING_TO_ASK}
        </p>
      )}
      <HelpButton senderLabel={senderLabel} />
      <PushSetup />
      {status === "active" && <StopSection />}
    </section>
  );
}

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
