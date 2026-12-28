import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./elder.css";

// 어르신 화면만 펴진고딕을 줄인 글꼴을 쓴다 (12/28 사용자 결정). 파일 설명: app/a/fonts/README.md
// optional: 늦게 오면 그 화면은 휴대폰 글꼴 그대로 둔다 (글자가 바뀌며 버튼 자리가 움직이지 않게)
const elderFont = localFont({
  src: [
    { path: "./fonts/TongjangAnbuSans-Medium.subset.woff2", weight: "500" },
    { path: "./fonts/TongjangAnbuSans-Bold.subset.woff2", weight: "700" },
  ],
  variable: "--font-elder",
  display: "optional",
});

// 어르신 화면(/a)만 '홈 화면에 추가하는 웹앱'으로 쓴다 (S10 · decisions D23).
// 앱 이름·아이콘은 public/elder.webmanifest에 있다.
export const metadata: Metadata = {
  title: "통장안부",
  description: "매달 나가는 돈이 잘 나갔는지 안부를 여쭙는 앱",
  manifest: "/elder.webmanifest",
  icons: {
    icon: "/elder-icon-192.png",
    apple: "/elder-apple-icon.png",
  },
  appleWebApp: { title: "통장안부", capable: true },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function ElderLayout({ children }: LayoutProps<"/a">) {
  return <div className={`${elderFont.variable} elder`}>{children}</div>;
}
