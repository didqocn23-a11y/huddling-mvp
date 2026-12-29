"use client";

import { useActionState } from "react";
import { unstable_rethrow } from "next/navigation";
import { failureText } from "./action-failure";
import { readFormValues } from "./form";

// useActionState에 '서버에 닿지 못함'을 더한 것 (12/29).
// 그냥 쓰면 인터넷이 끊긴 채 눌렀을 때 화면 전체가 오류 화면으로 바뀌고 적은 내용이 사라진다.
// 여기서는 { status: "error", message, values }로 바꿔 버튼 옆에 알린다.
export function useFormAction<S extends { status: string }>(
  action: (prev: S, formData: FormData) => Promise<S>,
  initial: S,
) {
  return useActionState<S, FormData>(async (prev, formData) => {
    try {
      return await action(prev as S, formData);
    } catch (thrown) {
      unstable_rethrow(thrown); // 다른 화면으로 보내기(redirect)는 Next가 처리하게 둔다
      console.error("form action failed", thrown);
      const values = readFormValues(formData);
      return {
        status: "error",
        message: failureText(thrown),
        values,
        unreached: true,
      } as unknown as S;
    }
  }, initial as Awaited<S>);
}

// React는 폼을 보낸 뒤 입력칸을 비운다. 실패했을 때 적은 글이 남아야 하는 폼에 onReset으로 붙인다.
export const keepInputs = (e: { preventDefault: () => void }) => e.preventDefault();
