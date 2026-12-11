import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

// 어르신 기기를 알아보는 표시값(쿠키). 어르신은 로그인하지 않는다 (decisions D18).
// 쿠키에는 무작위 값을 두고, DB에는 되돌릴 수 없게 바꾼 값(SHA-256)만 저장한다.

export const ELDER_DEVICE_COOKIE = "elder_device";
const TWO_YEARS_SECONDS = 60 * 60 * 24 * 365 * 2;

export function newDeviceToken() {
  return randomBytes(32).toString("base64url");
}

export function hashDeviceToken(deviceToken: string) {
  return createHash("sha256").update(deviceToken).digest("hex");
}

// 쿠키는 어르신 화면(/a)에서만 쓰인다.
export function deviceCookieOptions() {
  return {
    path: "/a",
    maxAge: TWO_YEARS_SECONDS,
    httpOnly: true, // 화면의 코드(자바스크립트)에서는 읽을 수 없게
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  };
}

// 지금 기기의 열쇠를 바꾼 값. 쿠키가 없으면 null.
export async function currentDeviceHash() {
  const token = (await cookies()).get(ELDER_DEVICE_COOKIE)?.value;
  return token ? hashDeviceToken(token) : null;
}
