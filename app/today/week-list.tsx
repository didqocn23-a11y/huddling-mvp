import { findForbidden } from "@/lib/messages";
import type { AskPreview } from "@/lib/outgoing";
import { formatDateWithWeekday } from "@/lib/schedule";
import { MessageCard } from "./message-card";

export type DayData = {
  date: string;
  previews: AskPreview[];
  editedByElder: Map<string, { id: string; body: string }>;
};

// 한 주 7일 목록. 날마다 줄여 보여 주고, 누르면 그날 문안이 펼쳐진다.
export function WeekList({
  weekData,
  picked,
  today,
}: {
  weekData: DayData[];
  picked: string;
  today: string;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {weekData.map(({ date, previews, editedByElder }) => (
        <li key={date} data-testid="week-day">
          <details
            open={previews.length > 0 && (date === picked || date === today)}
            className={`rounded border ${
              previews.length > 0 ? "border-gray-300" : "border-gray-200 text-gray-400"
            }`}
          >
            <summary className="cursor-pointer p-3">
              <span className="font-medium">
                {formatDateWithWeekday(date).replace(/^\d{4}년 /, "")}
                {date === today ? " · 오늘" : ""}
              </span>{" "}
              ·{" "}
              {previews.length === 0
                ? "문자 없음"
                : `문자 ${previews.length}통 · ${previews
                    .map((p) => `${p.elderName} ${p.sendTime}`)
                    .join(", ")}`}
              {previews.some(
                (p) =>
                  (editedByElder.has(p.elderId)
                    ? findForbidden(editedByElder.get(p.elderId)!.body)
                    : p.forbidden
                  ).length > 0,
              ) && <span className="ml-2 font-medium text-red-700">보낼 수 없는 문자 있음</span>}
            </summary>
            {previews.length > 0 && (
              <ul className="flex flex-col gap-3 p-3 pt-0">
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
                      items={p.items.map(({ itemId, dueDate, d0 }) => ({
                        itemId,
                        dueDate,
                        d0,
                      }))}
                      greetingLineId={p.greetingLineId}
                      editedMessageId={saved?.id ?? null}
                    />
                  );
                })}
              </ul>
            )}
          </details>
        </li>
      ))}
    </ul>
  );
}
