"use client";

import { useFormAction } from "@/lib/use-form-action";
import { setItemActive, type ToggleState } from "./item-actions";
import { ErrorText } from "@/components/ui";

const initialState: ToggleState = { status: "idle" };

// 항목 켜기·끄기 버튼. 누르는 동안과 실패했을 때를 화면에 보여 준다.
export function ItemToggle({
  itemId,
  active,
}: {
  itemId: string;
  active: boolean;
}) {
  const [state, formAction, pending] = useFormAction(
    setItemActive.bind(null, itemId, !active),
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-gray-400 px-2 py-1 text-sm text-black disabled:opacity-50"
      >
        {pending ? "바꾸는 중…" : active ? "끄기" : "켜기"}
      </button>
      {state.status === "error" && (
        <ErrorText small>{state.message}</ErrorText>
      )}
    </form>
  );
}
