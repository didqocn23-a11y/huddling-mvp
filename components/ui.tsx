import type { ButtonHTMLAttributes, ReactNode } from "react";

// 발신인 화면에서 여러 번 쓰는 화면 조각. 모양(Tailwind 글자)은 여기 한 곳에서 바꾼다.
// 어르신 화면(/a)은 글씨·버튼이 훨씬 커서 따로 둔다.

// 입력칸·고르기 칸 모양
export const INPUT_CLASS = "rounded border border-gray-400 px-3 py-2";

// 오류 안내 (색 없이 보통 글씨, 흑백 원칙). small이면 작은 글씨.
export function ErrorText({ children, small }: { children: ReactNode; small?: boolean }) {
  return (
    <p role="alert" className={small ? "text-sm" : ""}>
      {children}
    </p>
  );
}

// 저장했다는 안내 (색 없이 보통 글씨, 흑백 원칙)
export function SavedText({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="">
      {children}
    </p>
  );
}

// 이름표가 위에 붙은 입력칸 묶음
export function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}

// 누르는 느낌: 눌리는 동안 살짝 작아지고 흐려진다. 처리 중(disabled)에는 흐린 채로 (12/23 사용자·UX 검토)
export const PRESS_CLASS = "transition active:scale-95 active:opacity-80";
const BUTTON_CLASS = {
  // 저장·넣기 같은 주된 버튼 (검은 바탕)
  primary: `rounded bg-black px-3 py-2 text-white disabled:opacity-50 ${PRESS_CLASS}`,
  // 로그아웃·고치기 같은 보조 버튼 (테두리만)
  secondary: `rounded border border-gray-400 px-3 py-1 disabled:opacity-50 ${PRESS_CLASS}`,
} as const;

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON_CLASS }) {
  const base = BUTTON_CLASS[variant];
  return <button {...props} className={className ? `${base} ${className}` : base} />;
}
