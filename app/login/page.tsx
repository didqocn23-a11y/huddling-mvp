import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { BrandMark } from "@/components/brand";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-4 p-6">
      <BrandMark size={36} />
      <h1 className="text-xl font-bold">로그인</h1>
      <p className="text-sm text-ink-sub">
        이메일을 넣으면 로그인 링크를 메일로 보내 드려요.
      </p>
      <Suspense fallback={<p>불러오는 중…</p>}>
        <LoginFormWithError searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LoginFormWithError({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const { error } = await searchParams;
  return <LoginForm linkError={error === "link"} />;
}
