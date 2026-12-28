// S17: '미납 확인' 회차가 나가는 날부터 7일째(어르신이 2주를 고르셨으면 14일째)가 되면
// 발신인이 자기 휴대폰으로 지정인에게 안부 전화를 부탁한다 (D22: 앱은 문자를 보내지 않는다).
// '지금 할 일' 화면과 '보냄' 기록이 같은 규칙을 쓴다.
// 7일째 그날만이 아니라, 다 보내거나 '나갔어요'가 기록될 때까지 보인다 (12/15 UX 검토, 3-5).

import { addDays, daysBetween, statusOn, TIMELINE } from "./schedule";

export const GUARDIAN_UNPAID_KIND = "guardian_unpaid";
// S14: 어르신이 알림을 아예 멈추셨다고 지정인께 알리는 문자 (멈춘 날부터 7일, 어르신이 '예'로 해 두셨을 때만)
export const GUARDIAN_STOPPED_KIND = "guardian_stopped";
// S18: 다시 여쭤도 답이 없을 때 지정인께 돈 이야기 없이 안부 전화만 부탁 (12/23 UX 검토·사용자 '추천으로 해')
export const GUARDIAN_NO_REPLY_KIND = "guardian_no_reply";
// 이보다 오래된 회차는 '답 없음' 칸을 만들지 않는다 [가정: 한 달 지나면 마지막 날 물음이 이어받는다]
export const NO_REPLY_MAX_DAYS = 31;

export type GuardianNoticeElder = {
  status: string;
  paused_month?: string | null;
  first_notice_days: number;
  sample_consent_date: string | null;
};

// 나가는 날부터 센 날수가 첫 알림 날을 넘었나 ('미납 확인' 회차, 어르신 '진행 중')
export function guardianNoticeDue(
  occurrence: { state: string; d0: string },
  elder: GuardianNoticeElder,
  today: string,
) {
  const days = daysBetween(occurrence.d0, today);
  const due =
    occurrence.state === "unpaid" &&
    days >= elder.first_notice_days &&
    statusOn(elder, today) === "active";
  return { due, days };
}

// S19: 해결되지 않으면 단계마다 다시 (PRD 3장 시점표, 12/23 UX 검토·사용자 '추천으로 해').
// 단계 = 첫 알림 날(7/14일), 14일, 25일(급해요), 45일(급해요, 마지막). 2주를 고르셨으면 14일째가 첫 번째.
// 발신인 일 줄이기: 회차마다 칸은 하나(앞 단계를 안 보냈으면 그날 것으로 바뀜),
// 그 단계 날 앞 7일 안에 이미 보낸 지정인은 그 단계를 건너뛴다.
export const UNPAID_LATER_STAGES = [TIMELINE.guardianSecond, TIMELINE.urgent, TIMELINE.last] as const;
export const NOTICE_GAP_DAYS = 7;

export type SentNotice = { guardian_id: string; send_date: string };

export function unpaidNotice(
  occurrence: { state: string; d0: string },
  elder: GuardianNoticeElder,
  today: string,
  sent: SentNotice[], // 이 회차에 보낸 지정인 문자 (보냄)
) {
  const { due, days } = guardianNoticeDue(occurrence, elder, today);
  const stages = [
    elder.first_notice_days,
    ...UNPAID_LATER_STAGES.filter((d) => d > elder.first_notice_days),
  ];
  const stage = [...stages].reverse().find((d) => d <= days) ?? stages[0];
  const stageDate = addDays(occurrence.d0, stage);
  const gapFrom = addDays(stageDate, -NOTICE_GAP_DAYS);
  // 이 단계에 이미 보낸 것으로 보는가 (단계 날 앞 7일 안에 보냈으면 같은 단계로 친다)
  const doneFor = (guardianId: string) =>
    sent.some((m) => m.guardian_id === guardianId && m.send_date > gapFrom);
  const last = UNPAID_LATER_STAGES[UNPAID_LATER_STAGES.length - 1];
  return {
    due,
    days,
    stage,
    urgent: stage >= TIMELINE.urgent,
    last: stage === last,
    // '두 번째'는 이 단계 전에 실제로 보낸 것이 있을 때만 (14일째)
    second:
      stage === TIMELINE.guardianSecond &&
      stage !== elder.first_notice_days &&
      sent.some((m) => m.send_date <= gapFrom),
    doneFor,
  };
}

// 아예 멈추셨다고 알릴 때인가: '아예 멈춤' + 지정인에게 알리기 '예' + 멈춘 날부터 7일 안
export function stopNoticeDue(
  elder: { status: string; stopped_at: string | null; notify_on_stop: boolean },
  stopSince: string,
  toDate: (iso: string) => string,
) {
  return (
    elder.status === "stopped" &&
    !!elder.stopped_at &&
    elder.notify_on_stop &&
    toDate(elder.stopped_at) >= stopSince
  );
}

// S18 '답 없음': 어르신마다 한 칸 (문자에 항목이 없어서 회차마다면 같은 문자가 두 번 간다).
// 회차 조건: 아직 '확인 전' + 3일째 다시 여쭌 물음이 나갔거나 안 닿음 + 나가기로 한 날부터
// 어르신이 고르신 첫 알림 날(7일/14일)이 지남 + 한 달 안.
// 그사이(처음 여쭌 날부터) 다른 물음에는 답하셨어도 만든다 (12/28: 하나만 답하고 닫으시면 남은 돈의
// 연락이 끝내 가지 않았다). 그때는 partial = true로 알려서 문안을 사실대로 "답이 오지 않은 것이 있습니다"로 쓴다.
// 날수는 처음 여쭌 날(D+1)부터 센다: 7일째면 "6일째 답이 오지 않았습니다".
export type NoReplyOccurrence = {
  id: string;
  d0: string;
  state: string;
  askDates: string[]; // 이 회차가 들어간 어르신 물음(보냄·안 닿음)의 보낼 날
};

export function noReplyDue(
  occurrences: NoReplyOccurrence[],
  elder: GuardianNoticeElder,
  elderReplyDates: string[], // 그 어르신이 직접 답하신 날 (한국 날짜)
  today: string,
) {
  if (statusOn(elder, today) !== "active") return null;
  const due = occurrences.filter((o) => {
    const days = daysBetween(o.d0, today);
    return (
      o.state === "pending" &&
      days >= elder.first_notice_days &&
      days <= NO_REPLY_MAX_DAYS &&
      o.askDates.some((d) => d >= addDays(o.d0, TIMELINE.askAgain))
    );
  });
  if (due.length === 0) return null;
  const earliest = due.reduce((a, b) => (a.d0 <= b.d0 ? a : b));
  const firstAsk = addDays(earliest.d0, TIMELINE.askFirst);
  return {
    occurrenceIds: due.map((o) => o.id),
    occurrences: due,
    days: daysBetween(firstAsk, today),
    // 여쭌 뒤로 다른 물음에는 답하셨다
    partial: elderReplyDates.some((d) => d >= firstAsk),
  };
}
