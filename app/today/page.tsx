import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { signOut } from "../login/actions";

export default function TodayPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-6">
      <h1 className="text-xl font-bold">오늘</h1>
      <Suspense fallback={<p>불러오는 중…</p>}>
        <SignedInBar />
      </Suspense>
      <nav className="flex gap-3">
        <Link href="/elders" className="underline">
          어르신 목록
        </Link>
      </nav>
    </main>
  );
}

async function SignedInBar() {
  // proxy.ts가 먼저 막지만, 화면에서도 한 번 더 확인한다.
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="flex items-center justify-between rounded border border-gray-300 p-3">
      <p>
        로그인됨: <span className="font-medium">{user.email}</span>
      </p>
      <form action={signOut}>
        <button
          type="submit"
          className="rounded border border-gray-400 px-3 py-1"
        >
          로그아웃
        </button>
      </form>
    </div>
  );
}
