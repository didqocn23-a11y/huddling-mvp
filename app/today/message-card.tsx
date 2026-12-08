"use client";

import { useActionState, useState } from "react";
import {
  revertMessageEdit,
  saveMessageEdit,
  type EditState,
} from "./actions";

type Props = {
  elderId: string;
  elderName: string;
  sendDate: string;
  sendTime: string;
  body: string;
  forbidden: string[];
  itemsLabel: string;
  items: { itemId: string; dueDate: string; d0: string }[];
  greetingLineId: string | null;
  // 운영자가 고쳐 저장한 문안이면 그 문자 ID
  editedMessageId: string | null;
};

const initialState: EditState = { status: "idle" };

// 나갈 자동 문자 한 통: 문안 보기, 고치기, 처음 문안으로 되돌리기
export function MessageCard(props: Props) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (prev: EditState, formData: FormData) => {
      const result = await saveMessageEdit(prev, formData);
      if (result.status === "saved") setEditing(false);
      return result;
    },
    initialState,
  );
  const [revertState, revertAction, reverting] = useActionState(
    async () => revertMessageEdit(props.editedMessageId ?? ""),
    initialState,
  );
  const blocked = props.forbidden.length > 0;

  return (
    <li
      data-testid="outgoing-message"
      className={`flex flex-col gap-2 rounded border p-3 ${
        blocked ? "border-red-600 bg-red-50" : "border-gray-300"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="font-medium">{props.elderName}님</span> · {props.sendTime}에 나감
        </span>
        <span className="text-sm text-gray-600">{props.itemsLabel}</span>
      </div>

      {blocked && (
        <p role="alert" className="font-medium text-red-700">
          보낼 수 없어요. 금지어·링크: {props.forbidden.join(", ")}
        </p>
      )}

      {editing ? (
        <form action={formAction} className="flex flex-col gap-2">
          <input type="hidden" name="elder_id" value={props.elderId} />
          <input type="hidden" name="send_date" value={props.sendDate} />
          <input type="hidden" name="send_time" value={props.sendTime} />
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
              className="rounded bg-black px-3 py-1 text-white disabled:opacity-50"
            >
              {pending ? "저장하는 중…" : "저장"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded border border-gray-400 px-3 py-1"
            >
              취소
            </button>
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
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded border border-gray-400 px-3 py-1 text-sm"
            >
              문안 고치기
            </button>
            {props.editedMessageId && (
              <>
                <span className="text-sm text-orange-700">고친 문안</span>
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

      {state.status === "error" && (
        <p role="alert" className="text-red-700">
          {state.message}
        </p>
      )}
      {revertState.status === "error" && (
        <p role="alert" className="text-red-700">
          {revertState.message}
        </p>
      )}
    </li>
  );
}
