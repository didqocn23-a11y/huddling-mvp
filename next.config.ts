import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 첫 화면은 오늘 화면으로 보낸다. 로그인 안 했으면 proxy.ts가 /login으로 보낸다.
  async redirects() {
    return [{ source: "/", destination: "/today", permanent: false }];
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
