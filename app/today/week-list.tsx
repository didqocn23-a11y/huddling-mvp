import { findForbidden, NO_REPLY_YET, REASK_LABEL } from "@/lib/messages";
import type { AskPreview } from "@/lib/outgoing";
import { formatDateWithWeekday } from "@/lib/schedule";
import { MessageCard } from "./message-card";

// 저장된 문자: 발신인이 고친 것, 또는 보냈거나 보내려다 안 된 것 (S11)
export type SavedMessage = {
  id: string;
  body: string;
  status: string;
  edited: boolean;
  sentAt: string | null;
  failReason: string | null;
};

export type DayData = {
  date: string;
  previews: AskPreview[];
  editedByElder: Map<string, SavedMessage>;
};

// 한 주 7일 목록. 날마다 줄여 보여 주고, 누르면 그날 문안이 펼쳐진다.
export function WeekList({
  weekData,
  picked,
  today,
  answers,
  offElders,
}: {
  weekData: DayData[];
  picked: string;
  today: string;
  // "항목ID|나가는 날" → 어르신 답 (S12)
  answers: Map<string, string>;
  // 알림 길이 끊겼거나(G7) 아직 시작 전인(D40) 분과 그 까닭. 오늘부터 앞날 줄에만 붙인다.
  offElders: Map<string, string>;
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
                    .map(
                      (p) =>
                        `${p.elderName} ${p.sendTime}${
                          date >= today && offElders.has(p.elderId) ? ` (${offElders.get(p.elderId)})` : ""
                        }`,
                    )
                    .join(", ")}`}
              {previews.some(
                (p) =>
                  (editedByElder.has(p.elderId)
                    ? findForbidden(editedByElder.get(p.elderId)!.body)
                    : p.forbidden
                  ).length > 0,
              ) && <span className="ml-2 font-medium">보낼 수 없는 문자 있음</span>}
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
                      kind={p.kind}
                      body={body}
                      forbidden={saved ? findForbidden(body) : p.forbidden}
                      itemsLabel={p.items
                        .map(
                          (i) => `${i.name}(${i.institution})${i.reask ? ` · ${REASK_LABEL}` : ""}`,
                        )
                        .join(", ")}
                      items={p.items.map(({ itemId, dueDate, d0 }) => ({
                        itemId,
                        dueDate,
                        d0,
                      }))}
                      greetingLineId={p.greetingLineId}
                      editedMessageId={saved?.edited && saved.status === "preview" ? saved.id : null}
                      status={saved?.status ?? "preview"}
                      sentAt={saved?.sentAt ?? null}
                      failReason={saved?.failReason ?? null}
                      // 보낸 문자만 답을 보여 준다
                      answerLines={
                        saved?.status === "sent"
                          ? p.items.map(
                              (i) =>
                                `${i.name}(${i.institution}): ${
                                  answers.get(`${i.itemId}|${i.dueDate}`) ?? NO_REPLY_YET
                                }`,
                            )
                          : []
                      }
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
