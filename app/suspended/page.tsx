import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient, requirePageUser } from "@/lib/supabase/server";
import { SUSPENDED_ALERTS, SUSPENDED_TITLE, SUSPENDED_WHAT_TO_DO } from "@/lib/messages";
import { Button } from "@/components/ui";
import { signOut } from "../login/actions";

// S23 정지된 발신인이 보는 화면 (12/22 UX 검토). 무엇이 일어났고, 무엇이 멈췄고, 무엇을 하면 되는지.
// 정지가 아니면 '오늘'로 보낸다.

export default function SuspendedPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-6">
      <Suspense fallback={<p>불러오는 중…</p>}>
        <Suspended />
      </Suspense>
    </main>
  );
}

async function Suspended() {
  const user = await requirePageUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("operator_status")
    .select("suspended_at")
    .eq("operator_id", user.id)
    .maybeSingle();
  if (!data?.suspended_at) redirect("/today");
  return (
    <section className="flex flex-col items-start gap-3">
      <h1>{SUSPENDED_TITLE}</h1>
      <p>{SUSPENDED_ALERTS}</p>
      <p>{SUSPENDED_WHAT_TO_DO}</p>
      <form action={signOut}>
        <Button variant="secondary" type="submit">
          로그아웃
        </Button>
      </form>
    </section>
  );
}
