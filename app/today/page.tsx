import { Suspense } from "react";
import { BrandSymbol } from "@/components/brand";
import Link from "next/link";
import { createClient, requirePageUser } from "@/lib/supabase/server";
import { formatMonthDay, todayKst } from "@/lib/dates";
import { ASK_KINDS, buildAskD1Previews, isAskKind } from "@/lib/outgoing";
import { lastGreetingByElder } from "@/lib/ask-messages";
import { METRICS_TITLE, NO_REPLY_YET, PUSH_OFF_LABEL, replyLabel, SETUP_LABEL } from "@/lib/messages";
import { addDays, isValidDate, statusOn, weekday } from "@/lib/schedule";
import { signOut } from "../login/actions";
import { WeekList } from "./week-list";
import { pushOffElders, senderPushReady } from "@/lib/push-health";
import { loadSetupSteps } from "@/lib/setup-steps";
import { TodoNow } from "./todo";
import { SenderPushSetup } from "./sender-push-setup";
import { Button, ErrorText } from "@/components/ui";
import { many, withCode } from "@/lib/form";

type Linked = {
  send_date: string;
  status: string;
  kind: string;
  guardian_id: string | null;
};

export default function TodayPage({ searchParams }: PageProps<"/today">) {
  return (
    // 위에서 아래로: 지금 할 일 → (알림 안 켰으면) 알림 켜기 → 이번 주 문자 → 작은 설정·로그인.
    // 맨 위에는 지금 할 일만 (가이드라인 3-1, 12/15 UX 검토). order-*는 알림 칸이 켜진 뒤 맨 아래로 가게 하려고.
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-6">
      <header className="order-1 flex items-center justify-between">
        <h1 className="flex items-center gap-3 text-xl font-bold">
          <BrandSymbol size={28} />
          오늘
        </h1>
        <nav className="flex gap-2">
          <Link
            href="/elders"
            className="inline-flex min-h-11 items-center rounded-[10px] border border-ink px-4 text-sm"
          >
            어르신 목록
          </Link>
        </nav>
      </header>
      <div className="order-2">
        <Suspense fallback={<p>불러오는 중…</p>}>
          <TodoNow />
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <PushSetupSlot />
      </Suspense>
      <div className="order-4 border-t border-gray-300 pt-4">
        <Suspense fallback={<p>불러오는 중…</p>}>
          {searchParams.then(({ date }) => (
            <Outgoing date={typeof date === "string" ? date : undefined} />
          ))}
        </Suspense>
      </div>
      <div className="order-6">
        <Suspense fallback={null}>
          <SignedInBar />
        </Suspense>
      </div>
    </main>
  );
}

// 알림을 받을 곳이 하나도 없으면 '지금 할 일'이 대신 보여 준다 (todo.tsx). 같은 칸이 두 번 나오지 않게.
async function PushSetupSlot() {
  await requirePageUser();
  return (await senderPushReady(await createClient())) ? <SenderPushSetup /> : null;
}

async function SignedInBar() {
  const user = await requirePageUser();

  return (
    <div className="flex items-center justify-between gap-2 border-t border-gray-300 pt-3 text-sm">
      <p>
        로그인됨: <span>{user.email}</span>
      </p>
      {/* 실험 결과는 할 일이 아니라 맨 아래 작은 링크로 (가이드라인 3-1, 12/23 PM·UX 검토) */}
      <Link href="/metrics" className="underline">
        {METRICS_TITLE}
      </Link>
      <form action={signOut}>
        <Button variant="secondary" type="submit">
          로그아웃
        </Button>
      </form>
    </div>
  );
}

// 주 넘기기: 손가락으로 누르기 좋은 테두리 버튼
const WEEK_BUTTON =
  "rounded border border-gray-400 px-3 py-2 text-sm active:bg-gray-200";

// 고른 날이 든 주(월~일)의 '다음 날 묻는 문자'를 날마다 보여 준다.
// 보기만 하고 저장하지 않는다 (decisions D8).
async function Outgoing({ date: rawDate }: { date?: string }) {
  await requirePageUser();

  const today = todayKst();
  const picked = rawDate && isValidDate(rawDate) ? rawDate : today;
  // 그 주의 월요일 (0=일 … 6=토)
  const monday = addDays(picked, -((weekday(picked) + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const sunday = days[6];

  // 내 것만 보인다. 걸러 내는 일은 DB 권한(RLS)이 한다.
  const supabase = await createClient();
  // 한꺼번에 부른다. 회차의 답은 회차에 붙여 받는다 (12/23 데이터 길 점검: 기다림 네 번 → 두 번)
  const [elders, items, holidays, greetings, edited, lastSent, occurrences] =
    await Promise.all([
      supabase
        .from("elders")
        .select("id, call_name, contact_time, status, paused_month, family, family_ok_at"),
      supabase
        .from("items")
        .select(
          "id, elder_id, name, institution, repeat, due_day, due_month, kind",
        )
        .eq("active", true),
      supabase.from("holidays").select("date"),
      supabase.from("greeting_lines").select("id, item_kind, text"),
      // 이번 주에 저장된 문자 (발신인이 고쳐 둔 것, 보냈거나 안 닿은 것)
      supabase
        .from("messages")
        .select(
          "id, elder_id, body, send_date, status, edited, sent_at, fail_reason",
        )
        .gte("send_date", monday)
        .lte("send_date", sunday)
        .in("kind", ASK_KINDS)
        .is("guardian_id", null),
      // 어르신마다 바로 전에 보낸 안부 문장 (겹치지 않게).
      // 실제 보내기(lib/send-asks.ts)와 같이 '보냄'인 문자만 센다 → 미리 보기 = 실제 문장 (12/14 사용자 결정)
      supabase
        .from("messages")
        .select("elder_id, greeting_line_id, send_date")
        .lte("send_date", sunday)
        .eq("status", "sent")
        .not("greeting_line_id", "is", null)
        .order("send_date", { ascending: false }),
      // 이번 주 문자에 묶인 회차와 어르신 답 (S12). 회차의 나간 날(D0)은 보낸 날보다 앞선다.
      supabase
        .from("occurrences")
        .select(
          "id, item_id, due_date, state, message_occurrences(messages(send_date, status, kind, guardian_id)), replies(occurrence_id, kind, reason, source, recorded_at)",
        )
        .gte("d0", addDays(monday, -31))
        .lte("d0", sunday)
        .order("recorded_at", { referencedTable: "replies", ascending: false }),
    ]);
  const replies = {
    data: (occurrences.data ?? [])
      .flatMap(
        (o) =>
          (o.replies ?? []) as {
            occurrence_id: string;
            kind: string;
            reason: string | null;
            source: string | null;
            recorded_at: string;
          }[],
      )
      // 가장 나중 답이 먼저 (DB 정렬에만 기대지 않는다)
      .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at)),
  };

  const failed = [
    elders,
    items,
    holidays,
    greetings,
    edited,
    lastSent,
    occurrences,
  ].find((r) => r.error);
  if (failed?.error) {
    return (
      <ErrorText>
        {withCode(
          "문자를 계산하지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
          failed.error,
        )}
      </ErrorText>
    );
  }

  const holidaySet = new Set((holidays.data ?? []).map((h) => h.date));

  // 이미 보냈거나 보내는 중인 묻기 문자에 묶인 회차 (그 뒤 답했어도 그날 목록에 남긴다, S16)
  const locked = new Set<string>();
  for (const o of occurrences.data ?? []) {
    for (const mo of (o.message_occurrences ?? []) as { messages: unknown }[]) {
      const list = many(mo.messages as Linked | Linked[] | null);
      for (const m of list) {
        if (!m || m.guardian_id !== null || m.status === "preview") continue;
        if (!isAskKind(m.kind)) continue;
        locked.add(`${m.send_date}|${o.item_id}|${o.due_date}`);
      }
    }
  }
  const activeElders = (elders.data ?? []).filter(
    (e) => statusOn(e, today) === "active",
  );
  const activeElderIds = new Set(activeElders.map((e) => e.id));
  // 알림 길이 끊긴 분 (G7). 못 불러와도 목록은 보여 준다.
  // 아직 시작 전인 분 (D40)도 표시한다: 알림이 안 가는데 가는 것처럼 보이지 않게.
  const [pushOff, setup] = await Promise.all([
    pushOffElders(supabase, [...activeElderIds]),
    loadSetupSteps(supabase, activeElders),
  ]);
  const offElders = new Map<string, string>([
    ...[...pushOff.data.keys()].map((id) => [id, PUSH_OFF_LABEL] as const),
    ...[...setup.data.keys()].map((id) => [id, SETUP_LABEL] as const),
  ]);
  const activeItems = (items.data ?? []).filter((i) =>
    activeElderIds.has(i.elder_id),
  );

  const weekData = days.map((date) => {
    // 그날보다 앞서 보낸 안부 문장
    const lastGreetings = lastGreetingByElder(lastSent.data ?? [], date);
    const editedByElder = new Map(
      (edited.data ?? [])
        .filter((m) => m.send_date === date)
        .map((m) => [
          m.elder_id,
          {
            id: m.id as string,
            body: m.body as string,
            status: m.status as string,
            edited: Boolean(m.edited),
            sentAt: (m.sent_at as string | null) ?? null,
            failReason: (m.fail_reason as string | null) ?? null,
          },
        ]),
    );
    const previews = buildAskD1Previews({
      date,
      elders: elders.data ?? [],
      items: items.data ?? [],
      holidays: holidaySet,
      greetings: greetings.data ?? [],
      lastGreetingByElder: lastGreetings,
      occurrences: occurrences.data ?? [],
      today,
      locked,
    });
    return { date, previews, editedByElder };
  });

  // 회차(항목·나가는 날)마다 어르신 답. 답이 여러 번이면 가장 나중 것 (S12)
  const latestReply = new Map<
    string,
    { kind: string; reason: string | null; source: string | null }
  >();
  for (const r of replies.data ?? []) {
    if (!latestReply.has(r.occurrence_id)) latestReply.set(r.occurrence_id, r);
  }
  const answers = new Map<string, string>();
  for (const o of occurrences.data ?? []) {
    const reply = latestReply.get(o.id);
    answers.set(
      `${o.item_id}|${o.due_date}`,
      reply ? replyLabel(reply.kind, reply.reason, reply.source) : NO_REPLY_YET,
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">
          이번 주 여쭐 것 (나간 다음 날 알림)
        </h2>
        <p>
          {formatMonthDay(monday)} ~ {formatMonthDay(sunday)}
          {days.includes(today) ? " · 이번 주" : ""}
        </p>
        <nav className="flex gap-2">
          <Link
            href={`/today?date=${addDays(monday, -7)}`}
            className={WEEK_BUTTON}
          >
            ← 지난주
          </Link>
          <Link href="/today" className={WEEK_BUTTON}>
            이번 주
          </Link>
          <Link
            href={`/today?date=${addDays(monday, 7)}`}
            className={WEEK_BUTTON}
          >
            다음 주 →
          </Link>
        </nav>
      </div>
      <WeekList
        weekData={weekData}
        picked={picked}
        today={today}
        answers={answers}
        offElders={offElders}
      />

      {/* 살펴보기 도구는 아래로 (12/15 UX 검토) */}
      <form action="/today" className="flex items-center gap-2 text-sm">
        <label className="flex items-center gap-1">
          다른 날 보기
          <input
            type="date"
            name="date"
            defaultValue={picked}
            className="rounded border border-gray-400 px-2 py-1"
          />
        </label>
        <button
          type="submit"
          className="rounded border border-gray-400 px-2 py-1"
        >
          보기
        </button>
      </form>

      <p data-testid="target-summary" className="text-sm text-gray-600">
        확인 대상: 진행 중 어르신 {activeElders.length}분 · 켜진 항목{" "}
        {activeItems.length}개
        {activeItems.length === 0 &&
          " — 어르신 목록에서 어르신을 골라 항목을 넣거나 켜 주세요"}
      </p>
    </section>
  );
}
