import { Suspense } from "react";
import Link from "next/link";
import { createClient, requirePageUser } from "@/lib/supabase/server";
import { formatKoreanDate, toKstDate } from "@/lib/dates";
import {
  ADMIN_ACTIVE,
  ADMIN_BACK,
  ADMIN_COLUMNS,
  ADMIN_EMPTY,
  ADMIN_HOW_TO_SUSPEND,
  ADMIN_LOAD_FAILED,
  ADMIN_ME,
  ADMIN_NEVER,
  ADMIN_NOT_ALLOWED,
  ADMIN_SUSPENDED,
  ADMIN_TITLE,
  adminCount,
} from "@/lib/messages";
import { ErrorText } from "@/components/ui";
import { withCode } from "@/lib/form";

// S23 관리자 화면 (decisions D17·D19, 12/22 사용자 결정). 메뉴 링크 없이 주소로만 들어온다.
// 숫자만 본다. 어르신 이름·답·전화번호는 DB 함수가 돌려주지 않는다. 정지·풀기는 Supabase에서 직접 한다.

type OverviewRow = {
  operator_id: string;
  email: string;
  joined_at: string;
  last_sign_in_at: string | null;
  elder_count: number;
  asks_this_month: number;
  suspended: boolean;
  is_me: boolean;
};

export default function AdminPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
      <Suspense fallback={<p>불러오는 중…</p>}>
        <Admin />
      </Suspense>
    </main>
  );
}

function day(iso: string | null) {
  return iso ? formatKoreanDate(toKstDate(iso)) : ADMIN_NEVER;
}

async function Admin() {
  await requirePageUser();
  const supabase = await createClient();
  const { data: isAdmin, error: adminError } = await supabase.rpc("is_admin");
  if (adminError || isAdmin !== true) {
    return (
      <section className="flex flex-col items-start gap-4">
        <p className="text-lg">{ADMIN_NOT_ALLOWED}</p>
        <Link href="/today" className="rounded border border-gray-400 px-3 py-1">
          {ADMIN_BACK}
        </Link>
      </section>
    );
  }

  const { data, error } = await supabase.rpc("admin_overview");
  const rows = (data ?? []) as OverviewRow[];
  return (
    <>
      <header className="flex items-center justify-between">
        <h1>{ADMIN_TITLE}</h1>
        <Link href="/today" className="rounded border border-gray-400 px-3 py-1 text-sm">
          오늘
        </Link>
      </header>
      {error ? (
        <ErrorText>{withCode(ADMIN_LOAD_FAILED, error)}</ErrorText>
      ) : rows.length === 0 ? (
        <p>{ADMIN_EMPTY}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-2">
                <th className="p-2">{ADMIN_COLUMNS.email}</th>
                <th className="p-2">{ADMIN_COLUMNS.joined}</th>
                <th className="p-2">{ADMIN_COLUMNS.elders}</th>
                <th className="p-2">{ADMIN_COLUMNS.asks}</th>
                <th className="p-2">{ADMIN_COLUMNS.lastLogin}</th>
                <th className="p-2">{ADMIN_COLUMNS.status}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.operator_id} data-testid="admin-row" className="border-b">
                  <td className="p-2">
                    {r.email}
                    {r.is_me && ` (${ADMIN_ME})`}
                  </td>
                  <td className="p-2">{day(r.joined_at)}</td>
                  <td className="p-2">{adminCount(r.elder_count)}</td>
                  <td className="p-2">{r.asks_this_month}</td>
                  <td className="p-2">{day(r.last_sign_in_at)}</td>
                  <td className={`p-2 ${r.suspended ? "font-bold" : ""}`}>
                    {r.suspended ? ADMIN_SUSPENDED : ADMIN_ACTIVE}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-sm text-gray-600">{ADMIN_HOW_TO_SUSPEND}</p>
    </>
  );
}
