// 통장안부 심볼: 펼친 통장 + 안부 세 줄 + 확인 표시 (docs/design.md 1장).
// 확인 표시를 크게: 은행 앱처럼 보이지 않고 '안부'로 읽히게 (12/27 UX 검토).
export function BrandSymbol({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="#C9431A" />
      <path d="M10 17h9M10 24h9M10 31h6" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="32" cy="24" r="10" fill="#fff" />
      <path
        d="M27.2 24.3l3.3 3.3 6.1-6.6"
        stroke="#C9431A"
        strokeWidth="3.4"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// 심볼 + 이름 (머리글용)
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-bold text-ink">
      <BrandSymbol size={size} />
      통장안부
    </span>
  );
}
