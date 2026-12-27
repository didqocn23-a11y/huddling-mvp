import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// 글꼴은 우리 사이트 안에 둔다. 남의 서버에서 늦게 오면 글자가 바뀌며 버튼 자리가 움직여
// 다른 버튼이 눌릴 수 있다 (12/27 UX 검토). 파일 설명: app/fonts/README.md
const pretendard = localFont({
  src: [
    { path: "./fonts/Pretendard-Regular.subset.woff2", weight: "400" },
    { path: "./fonts/Pretendard-Medium.subset.woff2", weight: "500" },
    { path: "./fonts/Pretendard-Bold.subset.woff2", weight: "700" },
  ],
  variable: "--font-pretendard",
  // optional: 늦게 오면 그 화면에서는 휴대폰 글꼴 그대로 둔다 (글자가 중간에 바뀌지 않게)
  display: "optional",
  fallback: ["Apple SD Gothic Neo", "Noto Sans KR", "sans-serif"],
});

export const metadata: Metadata = {
  // 링크 미리보기 그림(app/opengraph-image.png)의 전체 주소를 만들 때 쓴다
  metadataBase: new URL("https://huddling-mvp-delta.vercel.app"),
  title: "통장안부",
  description: "자동이체 다음 날, 어르신께 잘 나갔는지 여쭤 드리는 안부 서비스",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${pretendard.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
