"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LOGIN_CODE_DIGITS, LOGIN_CODE_FAILED, LOGIN_CODE_WRONG } from "@/lib/messages";

export type LoginState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string; email: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Supabase에 계정이 없는 이메일일 때 오는 오류 (새 가입을 막았으므로)
const NOT_ALLOWED_CODES = ["otp_disabled", "signup_disabled", "user_not_found"];

// 이메일로 로그인할 숫자를 보낸다 (메일 틀에 링크가 남아 있으면 링크로도 들어온다). 발신인 계정은 따로 만들어 두니 이미 있는 계정에만 보낸다.
export async function sendLoginLink(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();

  if (!EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "이메일 형식이 맞지 않아요.", email };
  }

  // 메일 링크가 돌아올 주소: 지금 접속한 사이트 주소 + /auth/callback
  const origin = (await headers()).get("origin") ?? "http://localhost:3000";

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      shouldCreateUser: false,
    },
  });

  if (error) {
    if (error.code && NOT_ALLOWED_CODES.includes(error.code)) {
      return {
        status: "error",
        message: "이 이메일로는 로그인할 수 없어요.",
        email,
      };
    }
    return {
      status: "error",
      message:
        error.status === 429
          ? "메일을 너무 자주 보냈어요. 잠시 뒤에 다시 시도해 주세요."
          : "메일을 보내지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
      email,
    };
  }

  return { status: "sent", email };
}

export type CodeState = { status: "idle" } | { status: "error"; message: string };

// 메일로 받은 숫자를 확인하고 '오늘'로 보낸다 (D40).
// 자릿수는 Supabase 설정(6~10)을 따르므로 여기서는 범위만 본다. 틀린 횟수 제한은 Supabase가 한다.
export async function verifyLoginCode(
  email: string,
  _prev: CodeState,
  formData: FormData,
): Promise<CodeState> {
  const token = String(formData.get("code") ?? "").replace(/[\s-]/g, "");
  if (typeof email !== "string" || !EMAIL_PATTERN.test(email) || !/^[0-9]{6,10}$/.test(token)) {
    return { status: "error", message: LOGIN_CODE_DIGITS };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) {
    // 틀린 숫자와 시간이 지난 숫자는 같은 코드(otp_expired)로 온다
    const wrong = error.code === "otp_expired" || error.status === 403;
    return { status: "error", message: wrong ? LOGIN_CODE_WRONG : LOGIN_CODE_FAILED };
  }
  redirect("/today");
}

// 로그아웃하고 로그인 화면으로 보낸다.
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
