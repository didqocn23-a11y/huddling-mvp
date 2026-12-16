// S17: '미납 확인' 회차가 나가는 날부터 7일째(어르신이 2주를 고르셨으면 14일째)가 되면
// 발신인이 자기 휴대폰으로 지정인에게 안부 전화를 부탁한다 (D22: 앱은 문자를 보내지 않는다).
// '지금 할 일' 화면과 '보냄' 기록이 같은 규칙을 쓴다.
// 7일째 그날만이 아니라, 다 보내거나 '나갔어요'가 기록될 때까지 보인다 (12/15 UX 검토, 3-5).

import { daysBetween, statusOn } from "./schedule";

export const GUARDIAN_UNPAID_KIND = "guardian_unpaid";
// S14: 어르신이 알림을 아예 멈추셨다고 지정인께 알리는 문자 (멈춘 날부터 7일, 어르신이 '예'로 해 두셨을 때만)
export const GUARDIAN_STOPPED_KIND = "guardian_stopped";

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
