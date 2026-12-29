import Link from "next/link";
import { createClient, requirePageUser } from "@/lib/supabase/server";
import {
  formatKoreanMonthDay,
  formatTimeKst,
  todayKst,
  toKstDate,
} from "@/lib/dates";
import { maskPhone } from "@/lib/elders";
import { CallButton } from "./call-button";
import { HelpCard } from "./help-card";
import { SenderPushSetup } from "./sender-push-setup";
import { GuardianCard, type GuardianCardProps } from "./guardian-card";
import { MonthCheckCard, type MonthCheckCardProps } from "./month-check-card";
import {
  GUARDIAN_STOPPED_KIND,
  GUARDIAN_UNPAID_KIND,
  stopNoticeDue,
  unpaidNotice,
} from "@/lib/guardian-notice";
import { ASK_KINDS, isSentElderAsk } from "@/lib/outgoing";
import {
  addDays,
  ELDER_ANSWER_DAYS,
  lastDayOfMonth,
  statusOn,
  STOP_NOTICE_DAYS,
} from "@/lib/schedule";
import { nextAskDate, pushOffElders, senderPushReady } from "@/lib/push-health";
import { loadNoReply } from "@/lib/no-reply";
import { loadSetupSteps } from "@/lib/setup-steps";
import {
  callButtonTo,
  TODO_FAILED,
  TODO_REST_FAILED,
  todoWaitingFold,
  guardianHelpText,
  MONTH_MARK_NOTE,
  monthEndTodo,
  guardianStoppedText,
  guardianNoReplyNotice,
  guardianUnpaidNotice,
  TODO_GUARDIAN_DO,
  TODO_NO_REPLY_NO_GUARDIAN,
  TODO_NO_REPLY_PUSH_OFF,
  TODO_NO_REPLY_PUSH_OFF_DO,
  TODO_NO_REPLY_SENT,
  todoNextMonthEnd,
  todoNoReply,
  TODO_GUARDIAN_STOP_DO,
  TODO_STOPPED_SHORT,
  TODO_SENDER_STOPPED_SHORT,
  replyLabel,
  todoNoGuardian,
  elderDisplayName,
  todoNoMoreSms,
  todoStage,
  TODO_URGENT_PREFIX,
  TODO_NONE,
  TODO_NO_ELDER,
  TODO_NO_ELDER_DO,
  SETUP_DO,
  SETUP_NOT_YET,
  TODO_NOT_DELIVERED,
  pushOffTodo,
  todoNotDelivered,
  todoPushOff,
  TODO_STOPPED,
  TODO_TITLE,
  todoAskUnknown,
  todoAskUnpaid,
  TODO_WAITING,
  TODO_WAITING_DO,
} from "@/lib/messages";
import { ErrorText } from "@/components/ui";
import { latestFirst, many, one, withCode } from "@/lib/form";

type Reply = {
  kind: string;
  reason: string | null;
  source: string;
  recorded_at: string;
};
type LinkedMessage = {
  id: string;
  kind: string;
  status: string;
  send_date: string;
  guardian_id: string | null;
  sent_at: string | null;
};

type Line = {
  key: string;
  elderId: string;
  text: string;
  href?: string; // 누르면 갈 곳 (없으면 그 어르신 '회차와 답')
  todo?: string; // 아랫줄: 할 일·여쭐 말 (굵게)
  phone?: string; // 할 일이 어르신께 전화하는 것이면 (12/29)
  // offSoon·off: 알림 끊김 (G7). 다음 물음이 이틀 안이면 굵게, 멀면 보통 글씨 (12/22 사용자)
  tone: "amber" | "red" | "offSoon" | "off" | "gray";
  testId: string;
};

// 챙길 줄은 굵게·진한 테두리, 기다리는 줄은 보통 글씨 (12/15 사용자: ★ 대신 눈에 띄게, 색은 나중에)
const TONE = {
  amber: "border-black font-bold",
  red: "border-black font-bold",
  offSoon: "border-black font-bold",
  off: "border-gray-300 bg-white text-gray-900 font-normal",
  gray: "border-gray-300 bg-white text-gray-900 font-normal",
} as const;

// 마지막 날 물음에서 고를 수 있는 회차: 마지막 날 앞 40일 안 (DB sender_month_pick과 같게) [가정]
const MONTH_PICK_DAYS = 40;

// 발신인 '오늘' 맨 위: 지금 할 일 (S13).
// - 마지막 날 '왔어요'·'모르겠어요' (S20): 전화로 여쭌 뒤 항목 고르기
// - 오늘 물음 안 닿음: 오늘 묻기가 안 닿은 분 (S11) → 물을 것 + 화면 열어 달라고 (G7, 한 줄로 합침)
// - 알림 안 닿아요: 보내지 않는 날에도 알림 길이 끊긴 분은 고쳐질 때까지 날마다 (G7)
// - 챙길 회차(지표상 ★): '아직 안 냈어요'·'모르겠어요'인 회차. 굵게 보인다. '나갔어요'가 기록될 때까지 남는다 (12/14 사용자 결정)
// - 답 기다림: 물음이 나갔는데(또는 안 닿았는데) 아직 답이 없는 회차 (최근 14일, 어르신 화면과 같게)
export async function TodoNow() {
  await requirePageUser();

  const today = todayKst();
  const supabase = await createClient();
  const [elders, failedToday, occurrences, helps] = await Promise.all([
    supabase
      .from("elders")
      .select(
        "id, call_name, phone, family, family_title, family_ok_at, status, stopped_at, stopped_by, notify_on_stop, paused_month, first_notice_days, sample_consent_date, hide_item_name",
      ),
    supabase
      .from("messages")
      .select("elder_id, message_occurrences(occurrences(items(name)))")
      .eq("send_date", today)
      .in("kind", ASK_KINDS)
      .is("guardian_id", null)
      .eq("status", "failed"),
    supabase
      .from("occurrences")
      .select(
        "id, elder_id, d0, state, month_mark, items(name, institution), replies(kind, reason, source, recorded_at), message_occurrences(messages(id, kind, status, send_date, guardian_id, sent_at))",
      )
      .in("state", ["pending", "unpaid"])
      .order("d0", { ascending: true }),
    // 아직 '확인함'이 안 된 도움 요청 (S15)
    supabase
      .from("help_requests")
      // 어르신 이름·번호를 함께 받는다: 어르신 목록을 못 불러와도 이 칸은 보이게 (12/29)
      .select("id, elder_id, requested_at, elders(call_name, phone, family, family_title)")
      .is("handled_at", null)
      .order("requested_at", { ascending: true }),
  ]);

  // 본인이 동의한 지정인 (도와주세요·미납 7일째 문자에 씀)과, 도움 요청에 이미 '보냄'을 누른 문자
  const helpIds = (helps.data ?? []).map((h) => h.id);
  const stopSince = addDays(today, -STOP_NOTICE_DAYS);
  const activeElders = (elders.data ?? []).filter(
    (e) => statusOn(e, today) === "active",
  );
  const activeIds = activeElders.map((e) => e.id);
  const [
    guardians,
    helpSent,
    stopSent,
    monthChecks,
    askItems,
    holidays,
    pushOff,
    noReply,
    setup,
    pushReady,
  ] = await Promise.all([
    supabase
      .from("guardians")
      .select("id, elder_id, call_name, phone")
      .not("consent_date", "is", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("messages")
      .select("id, help_request_id, guardian_id, sent_at")
      .in("help_request_id", helpIds)
      .eq("status", "sent")
      .order("sent_at", { ascending: false }), // 지정인마다 가장 최근 것을 먼저 찾게
    // 아예 멈추셨다고 지정인께 '보냄'을 누른 문자 (S14, 최근 7일)
    supabase
      .from("messages")
      .select("id, elder_id, guardian_id, sent_at")
      .eq("kind", GUARDIAN_STOPPED_KIND)
      .eq("status", "sent")
      .gte("send_date", stopSince)
      .order("sent_at", { ascending: true }), // 지도에 넣을 때 가장 최근 것이 남게
    // 마지막 날 물음에 '왔어요'·'모르겠어요'라고 하셨고 아직 항목을 안 고른 것 (S20)
    supabase
      .from("month_checks")
      .select("id, elder_id, ask_date, answer")
      .is("handled_at", null)
      .in("answer", ["came", "unknown"])
      .order("ask_date", { ascending: true }),
    // 알림 끊김의 '다음 물음' 날짜를 셈 (G7)
    supabase
      .from("items")
      .select("elder_id, repeat, due_day, due_month")
      .eq("active", true)
      .in("elder_id", activeIds),
    supabase.from("holidays").select("date"),
    pushOffElders(supabase, activeIds),
    // 다시 여쭤도 답이 없는 분 (S18)
    loadNoReply(supabase, activeElders, today),
    // 안부 알림이 가기 전에 남은 일 (D40)
    loadSetupSteps(supabase, activeElders),
    senderPushReady(supabase),
  ]);

  // 맨 위: 도와 달라고 하신 분 (D13). 다른 목록이 실패해도 이 칸은 먼저 보인다 (12/29).
  const guardiansFailed = Boolean(guardians.error ?? helpSent.error);
  const helpCards = (helps.data ?? []).map((h) => {
    const elder = one(h.elders) as {
      call_name: string;
      phone: string;
      family: boolean;
      family_title: string | null;
    } | null;
    return {
      helpRequestId: h.id,
      elderId: h.elder_id,
      displayName: elder ? elderDisplayName(elder) : "?",
      familyTitle: elder?.family ? (elder.family_title ?? null) : null,
      phone: elder?.phone ?? null,
      requestedTime: formatTimeKst(h.requested_at),
      smsText: guardianHelpText(elder?.call_name ?? "?"),
      guardians: guardiansFailed
        ? null
        : (guardians.data ?? [])
            .filter((g) => g.elder_id === h.elder_id)
            .map((g) => {
              const sent = (helpSent.data ?? []).find(
                (m) => m.help_request_id === h.id && m.guardian_id === g.id,
              );
              return guardianRow(
                g,
                today,
                sent?.sent_at
                  ? { id: sent.id, sent_at: sent.sent_at }
                  : undefined,
              );
            }),
    };
  });
  // 도와주세요 칸, 그 아래 알림을 받을 곳이 없다는 줄
  const top = (
    <>
      <h2 className="text-xl font-bold">{TODO_TITLE}</h2>
      {helpCards.map((card) => (
        <HelpCard key={card.helpRequestId} {...card} />
      ))}
      {!pushReady && <SenderPushSetup missing />}
    </>
  );

  const failed = [
    elders,
    failedToday,
    occurrences,
    helps,
    guardians,
    helpSent,
    stopSent,
    monthChecks,
    askItems,
    holidays,
    pushOff,
    noReply,
    setup,
  ].find((r) => r.error);
  if (failed?.error) {
    return (
      <section className="flex flex-col gap-2" data-testid="todo-now">
        {top}
        <ErrorText>
          {withCode(
            helpCards.length > 0 ? TODO_REST_FAILED : TODO_FAILED,
            failed.error,
          )}
        </ErrorText>
      </section>
    );
  }

  const name = new Map(
    (elders.data ?? []).map((e) => [e.id, elderDisplayName(e)]),
  );
  const elderById = new Map((elders.data ?? []).map((e) => [e.id, e]));
  const guardianCards: GuardianCardProps[] = [];
  const since = addDays(today, -ELDER_ANSWER_DAYS);
  const lines: Line[] = [];

  // 아직 시작 전 (D40): 남은 일 한 가지만. 이때 '알림 안 닿음' 줄은 틀린 안내라 띄우지 않는다.
  if ((elders.data ?? []).length === 0) {
    lines.push({
      key: "no-elder",
      elderId: "",
      href: "/elders",
      text: TODO_NO_ELDER,
      todo: TODO_NO_ELDER_DO,
      tone: "red",
      testId: "todo-setup",
    });
  }
  for (const [elderId, step] of setup.data) {
    lines.push({
      key: `setup-${elderId}`,
      elderId,
      href: `/elders/${elderId}#${step === "item" ? "items" : "connect"}`,
      text: `${name.get(elderId) ?? "?"} — ${SETUP_NOT_YET}`,
      todo: SETUP_DO[step],
      tone: "red",
      testId: "todo-setup",
    });
  }

  // 최근에 아예 멈추신 분 (S14). 어르신이 '지정인에게 알림'을 '예'로 해 두셨으면
  // 정해 두신 분께 문자 칸 (S17과 같은 모양). 다 보내면 원래 줄로 돌아간다.
  for (const e of elders.data ?? []) {
    if (e.status !== "stopped" || !e.stopped_at) continue;
    if (toKstDate(e.stopped_at) < stopSince) continue;
    const who = name.get(e.id) ?? "?";
    const text = `${who} — ${TODO_STOPPED}`;
    // 발신인이 직접 멈췄으면 줄은 띄우지 않고 지정인 문자 칸만 (12/24 UX 검토)
    const bySender = e.stopped_by === "sender";
    if (stopNoticeDue(e, stopSince, toKstDate)) {
      const consented = (guardians.data ?? []).filter(
        (g) => g.elder_id === e.id,
      );
      if (e.sample_consent_date && consented.length > 0) {
        const sent = new Map(
          (stopSent.data ?? [])
            .filter(
              (m) =>
                m.elder_id === e.id &&
                m.sent_at &&
                m.sent_at >= (e.stopped_at as string),
            )
            .map((m) => [
              m.guardian_id as string,
              { id: m.id, sent_at: m.sent_at as string },
            ]),
        );
        if (showCard(consented, sent, today)) {
          guardianCards.push({
            key: `stopped-${e.id}`,
            about: { kind: "stopped" },
            elderId: e.id,
            doText: TODO_GUARDIAN_STOP_DO,
            text: `${who} — ${bySender ? TODO_SENDER_STOPPED_SHORT : TODO_STOPPED_SHORT}`,
            smsText: guardianStoppedText(e.call_name),
            guardians: consented.map((g) =>
              guardianRow(g, today, sent.get(g.id)),
            ),
          });
          continue;
        }
      }
      // 지정인이 없거나 동의 전이면 줄만 (다시 시작은 어르신이 말씀하실 때만, D35)
    }
    if (bySender) continue;
    lines.push({
      key: `stopped-${e.id}`,
      elderId: e.id,
      text,
      tone: "amber",
      testId: "todo-stopped",
    });
  }

  // 다시 여쭤도 답이 없는 분 (S18, 12/23 UX 검토). 어르신마다 한 칸, 회색 '답 기다림' 줄을 대신한다.
  // 알림이 안 닿는 중이면 그 사실을 칸 맨 위에 먼저 보이고, 알림 끊김 줄은 칸에 합친다.
  const offMap = pushOff.data;
  const noReplyShown = new Set<string>(); // 답 기다림 줄을 대신한 회차
  const offMerged = new Set<string>(); // 알림 끊김 줄을 칸에 합친 어르신
  const itemOf = new Map(
    (occurrences.data ?? []).map((o) => {
      const item = one(o.items) as { name: string } | null;
      return [o.id, `${item?.name ?? "?"} ${formatKoreanMonthDay(o.d0)}`];
    }),
  );
  for (const [elderId, due] of noReply.data) {
    const elder = elderById.get(elderId);
    if (!elder) continue;
    due.occurrenceIds.forEach((id) => noReplyShown.add(id));
    const items = due.occurrenceIds
      .map((id) => itemOf.get(id) ?? "?")
      .join(", ");
    const what = `${name.get(elderId) ?? "?"} · ${items}`;
    const consented = (guardians.data ?? []).filter(
      (g) => g.elder_id === elderId,
    );
    const off = offMap.has(elderId);
    if (elder.sample_consent_date && consented.length > 0) {
      if (showCard(consented, due.sent, today)) {
        if (off) offMerged.add(elderId);
        guardianCards.push({
          key: `no-reply-${elderId}`,
          about: { kind: "no_reply" },
          elderId,
          warning: off ? TODO_NO_REPLY_PUSH_OFF : undefined,
          doText: off ? TODO_NO_REPLY_PUSH_OFF_DO : TODO_GUARDIAN_DO,
          text: `${what} — ${todoNoReply(due.days)}`,
          call: off
            ? {
                phone: elder.phone,
                label: callButtonTo(elderDisplayName(elder)),
              }
            : undefined,
          smsText: guardianNoReplyNotice(elder.call_name, due.days, due.partial),
          guardians: consented.map((g) =>
            guardianRow(g, today, due.sent.get(g.id)),
          ),
        });
        continue;
      }
      // 모두 보냈으면 보통 글씨 한 줄. 그다음은 마지막 날 물음.
      lines.push({
        key: `no-reply-${elderId}`,
        elderId,
        text: `${what} — ${TODO_NO_REPLY_SENT}`,
        todo: todoNextMonthEnd(lastDayOfMonth(today)),
        tone: "gray",
        testId: "todo-no-reply-sent",
      });
      continue;
    }
    lines.push({
      key: `no-reply-${elderId}`,
      elderId,
      text: `${what} — ${todoNoReply(due.days)}`,
      todo: TODO_NO_REPLY_NO_GUARDIAN,
      phone: elder.phone,
      tone: "red",
      testId: "todo-no-reply",
    });
  }

  // 알림 끊김 (G7). 오늘 물음이 안 닿은 분은 물을 것과 함께 한 줄로, 그 밖은 고쳐질 때까지 날마다.

  const failedElders = new Set<string>();
  for (const m of failedToday.data ?? []) {
    if (failedElders.has(m.elder_id)) continue;
    failedElders.add(m.elder_id);
    const itemNames = [
      ...new Set(
        (m.message_occurrences ?? [])
          .flatMap((mo) => many(mo.occurrences))
          .flatMap((o) => many(o?.items))
          .map((i) => (i as { name: string } | null)?.name)
          .filter((n): n is string => Boolean(n)),
      ),
    ];
    lines.push({
      key: `failed-${m.elder_id}`,
      elderId: m.elder_id,
      text: `${name.get(m.elder_id) ?? "?"} — ${TODO_NOT_DELIVERED}`,
      todo: todoNotDelivered(itemNames, offMap.get(m.elder_id) === "denied", setup.data.has(m.elder_id)),
      phone: elderById.get(m.elder_id)?.phone,
      tone: "amber",
      testId: "not-delivered-banner",
    });
  }
  const holidaySet = new Set((holidays.data ?? []).map((h) => h.date));
  for (const [elderId, why] of offMap) {
    if (failedElders.has(elderId) || offMerged.has(elderId) || setup.data.has(elderId)) continue;
    const next = nextAskDate(
      (askItems.data ?? []).filter((i) => i.elder_id === elderId),
      holidaySet,
      today,
    );
    lines.push({
      key: `off-${elderId}`,
      elderId,
      text: `${name.get(elderId) ?? "?"} — ${todoPushOff(next)}`,
      todo: pushOffTodo(why),
      // '찾아뵐 때 다시 연결하기'는 전화로 할 일이 아니다
      phone: why === "unsupported" ? undefined : elderById.get(elderId)?.phone,
      tone: next <= addDays(today, 2) ? "offSoon" : "off",
      testId: "todo-push-off",
    });
  }

  for (const o of occurrences.data ?? []) {
    const item = one(o.items) as { name: string; institution: string } | null;
    const itemName = item?.name ?? "?";
    const what = `${name.get(o.elder_id) ?? "?"} · ${itemName} ${formatKoreanMonthDay(o.d0)}`;

    if (o.state === "unpaid") {
      const latest = latestFirst(o.replies as Reply[] | null)[0];
      // 마지막 날 '고지서 왔어요'로 발신인이 고른 회차는 말로 붙인다 (★★·★, S20)
      const mark = o.month_mark ? ` ${MONTH_MARK_NOTE}` : "";
      const said = `${what}${latest ? ` — ${replyLabel(latest.kind, latest.reason, latest.source)}` : ""}${mark}`;
      let todo =
        latest?.kind === "unknown"
          ? todoAskUnknown(itemName)
          : todoAskUnpaid(itemName);

      // 7일째(2주면 14일째)부터: 정해 두신 분께 안부 전화 부탁 문자 (S17).
      // 해결되지 않으면 14·25·45일째 다시 (S19). 한 회차 한 칸, 그 단계에 안 보낸 지정인이 있을 때만.
      const elder = elderById.get(o.elder_id);
      const sentList = (
        (o.message_occurrences ?? []) as {
          messages: LinkedMessage | LinkedMessage[] | null;
        }[]
      )
        .flatMap((mo) => many(mo.messages))
        .filter(
          (m) =>
            m.kind === GUARDIAN_UNPAID_KIND &&
            m.guardian_id &&
            m.status === "sent",
        )
        .sort(bySentAt); // 지도에 넣을 때 가장 최근 것이 남게
      const notice = elder
        ? unpaidNotice(
            o,
            elder,
            today,
            sentList.map((m) => ({
              guardian_id: m.guardian_id as string,
              send_date: m.send_date,
            })),
          )
        : null;
      if (elder && item && notice?.due) {
        const consented = (guardians.data ?? []).filter(
          (g) => g.elder_id === o.elder_id,
        );
        if (elder.sample_consent_date && consented.length > 0) {
          // 모두 보냈으면 원래 줄로 돌아간다 (마지막 단계 뒤면 할 일을 바꾼다)
          // 이 단계에 보낸 기록 (지정인마다 마지막 것)
          const lastSent = new Map(
            sentList
              .filter(
                (m) => notice.doneFor(m.guardian_id as string) && m.sent_at,
              )
              .map((m) => [
                m.guardian_id as string,
                { id: m.id, sent_at: m.sent_at as string },
              ]),
          );
          if (showCard(consented, lastSent, today)) {
            guardianCards.push({
              key: o.id,
              about: { kind: "unpaid", occurrenceId: o.id },
              elderId: o.elder_id,
              urgent: notice.urgent,
              doText: TODO_GUARDIAN_DO,
              text: `${notice.urgent ? TODO_URGENT_PREFIX : ""}${said} · ${todoStage(notice.days, notice)}`,
              smsText: guardianUnpaidNotice({
                elderName: elder.call_name,
                d0: o.d0,
                institution: item.institution,
                itemName: item.name,
                hideItemName: elder.hide_item_name,
                days: notice.days,
                urgent: notice.urgent,
              }),
              guardians: consented.map((g) =>
                guardianRow(g, today, lastSent.get(g.id)),
              ),
            });
            continue;
          }
          if (notice.last) todo = todoNoMoreSms(itemName);
        } else {
          todo = todoNoGuardian(notice.days, itemName);
        }
      }

      lines.push({
        key: o.id,
        elderId: o.elder_id,
        text: said,
        todo,
        phone: elder?.phone,
        tone: "red",
        testId: "todo-unpaid",
      });
      continue;
    }

    // 답 기다림: 이미 여쭌 회차만 (미리 보기·보내는 중은 아직 아님)
    const asked = (
      (o.message_occurrences ?? []) as {
        messages: LinkedMessage | LinkedMessage[] | null;
      }[]
    )
      .flatMap((mo) => many(mo.messages))
      .some((m) => isSentElderAsk(m) && m.send_date >= since);
    // 오늘 물음이 안 닿은 분은 위 줄에서 챙긴다 ('기다리기'는 틀린 안내라 뺀다, 12/22 UX 검토)
    // 답 없음 칸(S18)에 든 회차도 뺀다
    if (asked && !failedElders.has(o.elder_id) && !noReplyShown.has(o.id)) {
      lines.push({
        key: o.id,
        elderId: o.elder_id,
        text: `${what} — ${TODO_WAITING}`,
        todo: TODO_WAITING_DO,
        tone: "gray",
        testId: "todo-waiting",
      });
    }
  }

  // 마지막 날 물음에 '왔어요'·'모르겠어요' (S20). 그달 회차 중에서 고른다.
  const checks = monthChecks.data ?? [];
  const monthCards: MonthCheckCardProps[] = [];
  if (checks.length > 0) {
    const earliest = addDays(checks[0].ask_date, -MONTH_PICK_DAYS);
    const { data: candidates, error: candidatesError } = await supabase
      .from("occurrences")
      .select("id, elder_id, d0, items(name)")
      .in("elder_id", [...new Set(checks.map((c) => c.elder_id))])
      .gte("d0", earliest)
      .order("d0", { ascending: true });
    for (const c of checks) {
      const words = monthEndTodo(c.answer as "came" | "unknown");
      monthCards.push({
        checkId: c.id,
        elderId: c.elder_id,
        text: `${name.get(c.elder_id) ?? "?"} — ${words.said}`,
        todo: words.todo,
        phone: elderById.get(c.elder_id)?.phone ?? null,
        choices: candidatesError ? null : (candidates ?? [])
          .filter(
            (o) =>
              o.elder_id === c.elder_id &&
              o.d0 <= c.ask_date &&
              o.d0 >= addDays(c.ask_date, -MONTH_PICK_DAYS),
          )
          .map((o) => ({
            occurrenceId: o.id,
            label: `${(one(o.items) as { name: string } | null)?.name ?? "?"} ${formatKoreanMonthDay(o.d0)}`,
          })),
      });
    }
  }

  // 멈춤·오늘 안 닿음 → 미납 ★ → 알림 끊김 → 답 기다림 순서 (12/22 UX 검토)
  const order: Line["tone"][] = ["amber", "red", "offSoon", "off", "gray"];
  lines.sort((a, b) => order.indexOf(a.tone) - order.indexOf(b.tone));

  const waiting = lines.filter((l) => l.tone === "gray");

  return (
    <section className="flex flex-col gap-2" data-testid="todo-now">
      {top}
      {/* 급해요(25·45일째) 칸은 도와주세요 바로 아래 (S19), 오늘 다 보낸 회색 칸은 맨 아래 (12/23 UX 검토) */}
      {[...guardianCards]
        .sort((a, b) => cardRank(a) - cardRank(b))
        .map((card) => (
          <GuardianCard {...card} key={card.key} />
        ))}
      {monthCards.map((card) => (
        <MonthCheckCard key={card.checkId} {...card} />
      ))}
      {pushReady &&
      lines.length === 0 &&
      helpCards.length === 0 &&
      guardianCards.length === 0 &&
      monthCards.length === 0 ? (
        <p className="text-gray-600">{TODO_NONE}</p>
      ) : (
        <>
          <LineList lines={lines.filter((l) => l.tone !== "gray")} />
          {/* 할 일 없는 줄(답 기다림 등)은 한 줄로 접는다. 맨 위에는 할 일만 (가이드라인 3-1, 12/23 PM·UX 검토) */}
          {waiting.length > 0 && (
            <details data-testid="todo-waiting-fold">
              <summary className="cursor-pointer list-none rounded border border-gray-300 p-3 text-gray-900 active:bg-gray-200 [&::-webkit-details-marker]:hidden">
                {todoWaitingFold(waiting.length)}
              </summary>
              <div className="mt-2">
                <LineList lines={waiting} />
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}

// 지금 할 일 줄들 (누르면 그 어르신 '회차와 답'으로)
function LineList({ lines }: { lines: Line[] }) {
  if (lines.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {lines.map((line) => (
        <li
          key={line.key}
          className={`flex flex-col rounded border-2 ${TONE[line.tone]}`}
        >
          <Link
            href={line.href ?? `/elders/${line.elderId}#answers`}
            data-testid={line.testId}
            role={line.tone === "amber" ? "alert" : undefined}
            className="flex items-center gap-3 p-3 active:bg-gray-200"
          >
            {/* 오른쪽 '›' = 눌러서 들어가기 (12/15 UX 검토: 줄이 버튼처럼 안 보임) */}
            <span className="flex-1">
              {line.text}
              {line.todo && (
                <span className="mt-1 block font-bold">{line.todo}</span>
              )}
            </span>
            <span aria-hidden="true" className="text-3xl leading-none">
              ›
            </span>
          </Link>
          {/* 줄 전체가 링크라 버튼은 링크 밖, 같은 테두리 안에 둔다 */}
          {line.phone && (
            <div className="flex px-3 pb-3">
              <CallButton phone={line.phone} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

type SentRecord = { id: string; sent_at: string };

// 보낸 때 순서 (이른 것 → 늦은 것)
function bySentAt(
  a: { sent_at: string | null },
  b: { sent_at: string | null },
) {
  return (a.sent_at ?? "").localeCompare(b.sent_at ?? "");
}

// 지정인 칸 순서: 급해요 → 보통 → 오늘 다 보낸 칸
function cardRank(card: GuardianCardProps) {
  if (card.guardians.every((g) => g.sentTime)) return 2;
  return card.urgent ? 0 : 1;
}

// 지정인 한 분 줄: 이름, 뒤 네 자리, 보낸 시각, 되돌릴 기록 (오늘 적은 것만 되돌림)
function guardianRow(
  g: { id: string; call_name: string; phone: string },
  today: string,
  sent?: SentRecord,
) {
  return {
    id: g.id,
    name: g.call_name,
    phone: g.phone,
    maskedPhone: maskPhone(g.phone),
    sentTime: sent ? formatTimeKst(sent.sent_at) : null,
    messageId: sent?.id ?? null,
    undoable: Boolean(sent && toKstDate(sent.sent_at) === today),
  };
}

// 지정인 칸을 보일까: 아직 안 보낸 분이 있거나, 오늘 보낸 것이 있으면(회색으로 남겨 되돌릴 자리, 12/23 UX 검토)
function showCard(
  consented: { id: string }[],
  sent: Map<string, SentRecord>,
  today: string,
) {
  return (
    consented.some((g) => !sent.has(g.id)) ||
    [...sent.values()].some((m) => toKstDate(m.sent_at) === today)
  );
}
