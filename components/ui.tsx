import type { ButtonHTMLAttributes, ReactNode } from "react";
import { LOGIN_AGAIN, LOGIN_BUTTON } from "@/lib/messages";

// 발신인 화면에서 여러 번 쓰는 화면 조각. 모양(Tailwind 글자)은 여기 한 곳에서 바꾼다.
// 어르신 화면(/a)은 글씨·버튼이 훨씬 커서 따로 둔다.

// 입력칸·고르기 칸 모양
export const INPUT_CLASS = "min-h-11 rounded-[10px] border border-gray-400 px-3 py-2 focus:border-ink";

// 오류 안내 (색 없이 보통 글씨, 흑백 원칙). small이면 작은 글씨.
// 로그인이 풀렸다는 안내에는 할 일인 [로그인하기]를 함께 둔다 (12/29).
export function ErrorText({ children, small }: { children: ReactNode; small?: boolean }) {
  return (
    <p role="alert" className={small ? "text-sm" : ""}>
      {children}
      {children === LOGIN_AGAIN && (
        <a href="/login" className={`${LINK_BUTTON_CLASS} mt-2 flex w-fit`}>
          {LOGIN_BUTTON}
        </a>
      )}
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
export const PRESS_CLASS = "transition duration-100 ease-out active:scale-95 active:opacity-80";
// 모양 값은 docs/design.md. 발신인 화면에는 감색 버튼을 쓰지 않는다: '지금 할 일' 줄마다 버튼이
// 되풀이되어 '화면에 하나만'을 지킬 수 없고, 감색은 '어르신이 누르는 것'으로 남긴다 (12/27 UX 검토).
// 높이는 44px 이상 (휴대폰에서 누르기 쉽게, design-system 9번).
const BUTTON_CLASS = {
  // 저장·넣기 같은 주된 버튼 (먹 바탕)
  primary: `inline-flex min-h-11 items-center justify-center rounded-[10px] bg-ink px-4 py-2 font-medium text-white disabled:opacity-50 ${PRESS_CLASS}`,
  // 로그아웃·고치기 같은 보조 버튼 (먹 테두리)
  secondary: `inline-flex min-h-11 items-center justify-center rounded-[10px] border border-ink bg-white px-4 py-2 disabled:opacity-50 ${PRESS_CLASS}`,
} as const;

// 버튼처럼 보이는 링크 (전화하기, 로그인하기)
export const LINK_BUTTON_CLASS = BUTTON_CLASS.secondary;
export const LINK_MAIN_CLASS = BUTTON_CLASS.primary;

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON_CLASS }) {
  const base = BUTTON_CLASS[variant];
  return <button {...props} className={className ? `${base} ${className}` : base} />;
}
