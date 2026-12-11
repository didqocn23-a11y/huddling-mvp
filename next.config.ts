import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 첫 화면은 오늘 화면으로 보낸다. 로그인 안 했으면 proxy.ts가 /login으로 보낸다.
  async redirects() {
    return [{ source: "/", destination: "/today", permanent: false }];
  },
  // 알림 프로그램(sw.js)은 늘 새로 받게 한다 (S10)
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        source: "/elder.webmanifest",
        headers: [{ key: "Content-Type", value: "application/manifest+json; charset=utf-8" }],
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
