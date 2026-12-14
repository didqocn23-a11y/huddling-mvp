// 폼과 서버 함수가 같이 쓰는 작은 도구. 화면 쪽 코드에서도 불러도 된다 (비밀 값 없음).

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 어르신·항목·기기 등의 ID 모양이 맞는지
export function isUuid(value: string) {
  return UUID_PATTERN.test(value);
}

// 폼 입력을 { 칸 이름: 값 } 으로 꺼낸다. 오류가 나면 이 값을 화면에 다시 채운다.
export function readFormValues(formData: FormData, skip: string[] = []) {
  const values: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === "string" && !skip.includes(key)) values[key] = value;
  });
  return values;
}

// 원인을 찾을 수 있게 안내 문구 뒤에 오류 코드를 붙인다
export function withCode(message: string, error: { code?: string } | null | undefined) {
  return `${message} (오류 코드: ${error?.code ?? "없음"})`;
}

// 서버 함수가 화면에 돌려주는 흔한 모양: 처음 / 저장됨 / 오류
export type ActionState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; message: string };

// DB에서 묶어 가져온 표는 하나일 때도 목록으로 올 때가 있다. 하나로 꺼낸다.
export function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

// 위와 반대로, 언제나 목록으로 꺼낸다 (비어 있으면 빈 목록)
export function many<T>(value: T | T[] | null | undefined): T[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

// 답 목록을 가장 나중 답부터 (원래 목록은 그대로 둔다)
export function latestFirst<T extends { recorded_at: string }>(rows: T[] | null | undefined): T[] {
  return (rows ?? []).slice().sort((a, b) => b.recorded_at.localeCompare(a.recorded_at));
}
