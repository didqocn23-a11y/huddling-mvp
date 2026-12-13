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
