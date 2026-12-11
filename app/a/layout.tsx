import type { Metadata, Viewport } from "next";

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
  themeColor: "#15803d",
};

export default function ElderLayout({ children }: LayoutProps<"/a">) {
  return children;
}
