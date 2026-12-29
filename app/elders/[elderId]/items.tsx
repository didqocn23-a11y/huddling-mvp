import { createClient } from "@/lib/supabase/server";
import { formatDue } from "@/lib/items";
import { kindForName, kindLabel } from "@/lib/item-kinds";
import { createItem } from "./item-actions";
import { ItemForm } from "./item-form";
import { ItemToggle } from "./item-toggle";
import { ErrorText } from "@/components/ui";

// 어르신 한 분의 '꼬박꼬박 나가는 돈' 칸
export async function ItemsSection({ elderId }: { elderId: string }) {
  // 내 항목만 보인다. 걸러 내는 일은 DB 권한(RLS)이 한다.
  const supabase = await createClient();
  const { data: items, error } = await supabase
    .from("items")
    .select(
      "id, name, institution, repeat, due_day, due_month, kind, is_tax, active",
    )
    .eq("elder_id", elderId)
    .order("created_at", { ascending: true });

  return (
    <section id="items" className="flex flex-col gap-3">
      <h2 className="font-bold">꼬박꼬박 나가는 돈</h2>

      {error ? (
        <ErrorText>
          항목을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.
        </ErrorText>
      ) : items.length === 0 ? (
        <p className="rounded border border-dashed border-gray-400 p-4 text-gray-600">
          처음 만날 때 목록을 함께 짚어 주세요
        </p>
      ) : (
        <ul
          data-testid="item-list"
          className="flex flex-col divide-y divide-line rounded-xl border border-line"
        >
          {items.map((item) => (
            <li
              key={item.id}
              className={`flex items-center justify-between gap-2 p-3 ${
                item.active ? "" : "text-gray-400"
              }`}
            >
              <span>
                <span className="font-medium">{item.name}</span>
                {/* 직접 적은 이름이면 고른 종류를 보여 준다 (D25) */}
                {!kindForName(item.name) && (
                  <span className="text-sm text-gray-600">
                    {" "}
                    ({kindLabel(item.kind)} 종류)
                  </span>
                )}{" "}
                · {item.institution} · {formatDue(item)}
                {item.is_tax && (
                  <span className="ml-2 rounded px-1 text-sm">세금</span>
                )}
                <span className="ml-2 text-sm">
                  {item.active ? "켜짐" : "꺼짐"}
                </span>
              </span>
              <ItemToggle itemId={item.id} active={item.active} />
            </li>
          ))}
        </ul>
      )}

      <ItemForm action={createItem.bind(null, elderId)} />
    </section>
  );
}
