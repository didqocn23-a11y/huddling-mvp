import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { todayKst } from "@/lib/dates";
import { findForbidden } from "@/lib/messages";
import { buildAskD1Previews } from "@/lib/outgoing";
import { addDays, formatDateWithWeekday, isValidDate } from "@/lib/schedule";
import { signOut } from "../login/actions";
import { MessageCard } from "./message-card";

export default function TodayPage({ searchParams }: PageProps<"/today">) {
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
      <Suspense fallback={<p>불러오는 중…</p>}>
        {searchParams.then(({ date }) => (
          <Outgoing date={typeof date === "string" ? date : undefined} />
        ))}
      </Suspense>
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

// 고른 날 나갈 '다음 날 묻는 문자' 미리 보기. 보기만 하고 저장하지 않는다 (decisions D8).
async function Outgoing({ date: rawDate }: { date?: string }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const today = todayKst();
  const date = rawDate && isValidDate(rawDate) ? rawDate : today;

  // 내 것만 보인다. 걸러 내는 일은 DB 권한(RLS)이 한다.
  const supabase = await createClient();
  const [elders, items, holidays, greetings, edited, lastSent] = await Promise.all([
    supabase.from("elders").select("id, call_name, contact_time, status"),
    supabase
      .from("items")
      .select("id, elder_id, name, institution, repeat, due_day, due_month")
      .eq("active", true),
    supabase.from("holidays").select("date"),
    supabase.from("greeting_lines").select("id, item_name, text"),
    // 운영자가 고쳐 둔 그날 문자
    supabase
      .from("messages")
      .select("id, elder_id, body")
      .eq("send_date", date)
      .eq("kind", "ask_d1")
      .is("guardian_id", null),
    // 어르신마다 바로 전에 보낸 안부 문장 (겹치지 않게)
    supabase
      .from("messages")
      .select("elder_id, greeting_line_id, send_date")
      .lt("send_date", date)
      .in("status", ["scheduled", "sent"])
      .not("greeting_line_id", "is", null)
      .order("send_date", { ascending: false }),
  ]);

  const failed = [elders, items, holidays, greetings, edited, lastSent].find((r) => r.error);
  if (failed?.error) {
    return (
      <p role="alert" className="text-red-700">
        문자를 계산하지 못했어요. 잠시 뒤에 다시 시도해 주세요. (오류 코드:{" "}
        {failed.error.code ?? "없음"})
      </p>
    );
  }

  const lastGreetingByElder = new Map<string, string>();
  for (const row of lastSent.data ?? []) {
    if (!lastGreetingByElder.has(row.elder_id)) {
      lastGreetingByElder.set(row.elder_id, row.greeting_line_id as string);
    }
  }
  const editedByElder = new Map((edited.data ?? []).map((m) => [m.elder_id, m]));

  const previews = buildAskD1Previews({
    date,
    elders: elders.data ?? [],
    items: items.data ?? [],
    holidays: new Set((holidays.data ?? []).map((h) => h.date)),
    greetings: greetings.data ?? [],
    lastGreetingByElder,
  });

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">
          {formatDateWithWeekday(date)}
          {date === today ? " · 오늘" : ""}
        </h2>
        <div className="flex items-center gap-2 text-sm">
          <Link href={`/today?date=${addDays(date, -1)}`} className="underline">
            ← 어제
          </Link>
          <Link href="/today" className="underline">
            오늘
          </Link>
          <Link href={`/today?date=${addDays(date, 1)}`} className="underline">
            내일 →
          </Link>
        </div>
      </div>
      <form action="/today" className="flex items-center gap-2 text-sm">
        <label className="flex items-center gap-1">
          다른 날 보기
          <input
            type="date"
            name="date"
            defaultValue={date}
            className="rounded border border-gray-400 px-2 py-1"
          />
        </label>
        <button type="submit" className="rounded border border-gray-400 px-2 py-1">
          보기
        </button>
      </form>

      <h3 className="font-medium">나갈 자동 문자 (다음 날 묻기)</h3>
      {previews.length === 0 ? (
        <p className="rounded border border-dashed border-gray-400 p-4 text-gray-600">
          오늘 나갈 문자가 없어요
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {previews.map((p) => {
            const saved = editedByElder.get(p.elderId);
            const body = saved?.body ?? p.body;
            return (
              <MessageCard
                key={p.elderId}
                elderId={p.elderId}
                elderName={p.elderName}
                sendDate={p.sendDate}
                sendTime={p.sendTime}
                body={body}
                forbidden={saved ? findForbidden(body) : p.forbidden}
                itemsLabel={p.items
                  .map((i) => `${i.name}(${i.institution})`)
                  .join(", ")}
                items={p.items.map(({ itemId, dueDate, d0 }) => ({ itemId, dueDate, d0 }))}
                greetingLineId={p.greetingLineId}
                editedMessageId={saved?.id ?? null}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}
