import { createClient } from "@/lib/supabase/server";
import { formatDue } from "@/lib/items";
import { createItem, setItemActive } from "./item-actions";
import { ItemForm } from "./item-form";

// 어르신 한 분의 '꼬박꼬박 나가는 돈' 칸
export async function ItemsSection({ elderId }: { elderId: string }) {
  // 내 항목만 보인다. 걸러 내는 일은 DB 권한(RLS)이 한다.
  const supabase = await createClient();
  const { data: items, error } = await supabase
    .from("items")
    .select("id, name, institution, repeat, due_day, due_month, is_tax, active")
    .eq("elder_id", elderId)
    .order("created_at", { ascending: true });

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-bold">꼬박꼬박 나가는 돈</h2>

      {error ? (
        <p role="alert" className="text-red-700">
          항목을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.
        </p>
      ) : items.length === 0 ? (
        <p className="rounded border border-dashed border-gray-400 p-4 text-gray-600">
          처음 만날 때 목록을 함께 짚어 주세요
        </p>
      ) : (
        <ul
          data-testid="item-list"
          className="flex flex-col divide-y divide-gray-200 rounded border border-gray-300"
        >
          {items.map((item) => (
            <li
              key={item.id}
              className={`flex items-center justify-between gap-2 p-3 ${
                item.active ? "" : "text-gray-400"
              }`}
            >
              <span>
                <span className="font-medium">{item.name}</span> ·{" "}
                {item.institution} · {formatDue(item)}
                {item.is_tax && (
                  <span className="ml-2 rounded bg-yellow-100 px-1 text-sm text-yellow-900">
                    세금
                  </span>
                )}
                <span className="ml-2 text-sm">
                  {item.active ? "켜짐" : "꺼짐"}
                </span>
              </span>
              <form action={setItemActive.bind(null, item.id, !item.active)}>
                <button
                  type="submit"
                  className="rounded border border-gray-400 px-2 py-1 text-sm text-black"
                >
                  {item.active ? "끄기" : "켜기"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <ItemForm action={createItem.bind(null, elderId)} />
    </section>
  );
}
