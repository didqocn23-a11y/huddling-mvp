import type { ButtonHTMLAttributes, ReactNode } from "react";

// 발신인 화면에서 여러 번 쓰는 화면 조각. 모양(Tailwind 글자)은 여기 한 곳에서 바꾼다.
// 어르신 화면(/a)은 글씨·버튼이 훨씬 커서 따로 둔다.

// 입력칸·고르기 칸 모양
export const INPUT_CLASS = "rounded border border-gray-400 px-3 py-2";

// 오류 안내 (빨간 글씨). small이면 작은 글씨.
export function ErrorText({ children, small }: { children: ReactNode; small?: boolean }) {
  return (
    <p role="alert" className={small ? "text-sm text-red-700" : "text-red-700"}>
      {children}
    </p>
  );
}

// 저장했다는 안내 (초록 글씨)
export function SavedText({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-green-800">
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

const BUTTON_CLASS = {
  // 저장·넣기 같은 주된 버튼 (검은 바탕)
  primary: "rounded bg-black px-3 py-2 text-white disabled:opacity-50",
  // 로그아웃·고치기 같은 보조 버튼 (테두리만)
  secondary: "rounded border border-gray-400 px-3 py-1",
} as const;

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON_CLASS }) {
  const base = BUTTON_CLASS[variant];
  return <button {...props} className={className ? `${base} ${className}` : base} />;
}
