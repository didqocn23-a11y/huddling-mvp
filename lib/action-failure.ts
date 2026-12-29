import { CONNECTION_LOST, LOGIN_AGAIN, SUSPENDED_TITLE } from "./messages";

// 버튼을 눌렀는데 서버 함수까지 닿지 못한 까닭을 화면에 보일 글로 바꾼다 (12/29).
// proxy.ts가 로그인이 풀린 요청과 정지된 계정의 요청을 아래 낱말로 막는다.
// Next는 오류 답이 text/plain이면 그 글을 Error.message로 던진다. 그 밖은 인터넷이 끊긴 것으로 본다.
export const BLOCKED_LOGIN = "login_required";
export const BLOCKED_SUSPENDED = "account_suspended";

export function failureText(thrown: unknown) {
  const message = thrown instanceof Error ? thrown.message : "";
  if (message === BLOCKED_LOGIN) return LOGIN_AGAIN;
  if (message === BLOCKED_SUSPENDED) return SUSPENDED_TITLE;
  return CONNECTION_LOST;
}
