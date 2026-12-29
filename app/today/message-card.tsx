"use client";

import { keepInputs, useFormAction } from "@/lib/use-form-action";
import { useState } from "react";
import { revertMessageEdit, saveMessageEdit, type EditState } from "./actions";
import { Button, ErrorText } from "@/components/ui";
import { formatTimeKst } from "@/lib/dates";

type Props = {
  elderId: string;
  elderName: string;
  sendDate: string;
  sendTime: string;
  kind: string; // ask_d1 / ask_d3 (S16)
  body: string;
  forbidden: string[];
  itemsLabel: string;
  items: { itemId: string; dueDate: string; d0: string }[];
  greetingLineId: string | null;
  // 발신인이 고쳐 저장한 문안이면 그 문자 ID
  editedMessageId: string | null;
  // S11: preview(미리 보기) / scheduled(보내는 중) / sent(보냄) / failed(안 닿음) / needs_review(금지어로 막힘)
  status: string;
  sentAt: string | null;
  failReason: string | null;
  // 보낸 문자: 항목마다 어르신 답 (S12)
  answerLines: string[];
};

const FAIL_REASON: Record<string, string> = {
  no_device: "연결된 휴대폰이 없거나 알림이 안 닿아요",
  push_gone: "어르신 휴대폰에 알림이 안 닿았어요",
  push_error: "보내지 못했어요",
};

// 문자 상태 → 표시 글과 색 (S11). 상태가 늘면 이 표에 한 줄 더한다.
const STATUS_VIEW: Record<
  string,
  { label: (p: Pick<Props, "sentAt" | "failReason">) => string; color: string }
> = {
  preview: { label: () => "미리 보기", color: "bg-gray-100 text-gray-700" },
  scheduled: { label: () => "보내는 중", color: "" },
  sent: {
    label: ({ sentAt }) => `보냄${sentAt ? ` (${formatTimeKst(sentAt)})` : ""}`,
    color: "",
  },
  failed: {
    label: ({ failReason }) =>
      `안 닿음 · ${FAIL_REASON[failReason ?? ""] ?? "보내지 못했어요"} — 전화로 여쭤 주세요`,
    color: "",
  },
  needs_review: { label: () => "금지어로 막힘 (보내지 않았어요)", color: "" },
};

function StatusBadge({
  status,
  sentAt,
  failReason,
}: Pick<Props, "status" | "sentAt" | "failReason">) {
  const view = STATUS_VIEW[status] ?? STATUS_VIEW.preview;
  const label = view.label({ sentAt, failReason });
  const color = view.color;
  return (
    <span
      data-testid="message-status"
      className={`rounded px-2 py-0.5 text-sm font-medium ${color}`}
    >
      {label}
    </span>
  );
}

const initialState: EditState = { status: "idle" };

// 나갈 자동 문자 한 통: 문안 보기, 고치기, 처음 문안으로 되돌리기
export function MessageCard(props: Props) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useFormAction(
    async (prev: EditState, formData: FormData) => {
      const result = await saveMessageEdit(prev, formData);
      if (result.status === "saved") setEditing(false);
      return result;
    },
    initialState,
  );
  const [revertState, revertAction, reverting] = useFormAction(
    async () => revertMessageEdit(props.editedMessageId ?? ""),
    initialState,
  );
  const blocked = props.forbidden.length > 0;
  // 보냈거나 보내는 중이면 문안을 더 고칠 수 없다
  const locked = props.status !== "preview";

  return (
    <li
      data-testid="outgoing-message"
      className={`flex flex-col gap-2 rounded border p-3 ${blocked ? "" : "border-gray-300"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="font-medium">{props.elderName} 님</span> · {props.sendTime}에 나감{" "}
          <StatusBadge status={props.status} sentAt={props.sentAt} failReason={props.failReason} />
        </span>
        <span className="text-sm text-gray-600">{props.itemsLabel}</span>
      </div>

      {blocked && (
        <p role="alert" className="font-medium">
          보낼 수 없어요. 금지어·링크: {props.forbidden.join(", ")}
        </p>
      )}

      {editing ? (
        <form action={formAction} onReset={keepInputs} className="flex flex-col gap-2">
          <input type="hidden" name="elder_id" value={props.elderId} />
          <input type="hidden" name="send_date" value={props.sendDate} />
          <input type="hidden" name="send_time" value={props.sendTime} />
          <input type="hidden" name="kind" value={props.kind} />
          <input type="hidden" name="greeting_line_id" value={props.greetingLineId ?? ""} />
          <input type="hidden" name="items" value={JSON.stringify(props.items)} />
          <textarea
            name="body"
            defaultValue={props.body}
            rows={5}
            className="rounded border border-gray-400 p-2"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className="inline-flex min-h-11 items-center rounded-[10px] bg-ink px-4 py-2 text-white disabled:opacity-50"
            >
              {pending ? "저장하는 중…" : "저장"}
            </button>
            <Button variant="secondary" type="button" onClick={() => setEditing(false)}>
              취소
            </Button>
          </div>
        </form>
      ) : (
        <>
          <pre
            data-testid="message-body"
            className="whitespace-pre-wrap rounded bg-gray-100 p-2 font-sans"
          >
            {props.body}
          </pre>
          <div className={`flex flex-wrap items-center gap-2 ${locked ? "hidden" : ""}`}>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded border border-gray-400 px-3 py-1 text-sm"
            >
              문안 수정
            </button>
            {props.editedMessageId && (
              <>
                <span className="text-sm">수정한 문안</span>
                <form action={revertAction}>
                  <button
                    type="submit"
                    disabled={reverting}
                    className="rounded border border-gray-400 px-3 py-1 text-sm disabled:opacity-50"
                  >
                    처음 문안으로 되돌리기
                  </button>
                </form>
              </>
            )}
          </div>
        </>
      )}

      {props.answerLines.length > 0 && (
        <ul data-testid="answer-lines" className="flex flex-col gap-1 text-sm">
          {props.answerLines.map((line) => (
            <li key={line} className="rounded px-2 py-1">
              답 · {line}
            </li>
          ))}
        </ul>
      )}

      {state.status === "error" && <ErrorText>{state.message}</ErrorText>}
      {revertState.status === "error" && <ErrorText>{revertState.message}</ErrorText>}
    </li>
  );
}
