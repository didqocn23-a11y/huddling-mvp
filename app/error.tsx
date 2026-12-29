"use client";

import { useEffect } from "react";
import { Button, ErrorText } from "@/components/ui";
import { failureText } from "@/lib/action-failure";
import { LOGIN_AGAIN, SCREEN_FAILED, SCREEN_RELOAD } from "@/lib/messages";

// 발신인 화면을 그리다 예상하지 못한 오류가 났을 때 (12/29). 전에는 영어 화면이 나왔다.
export default function SenderError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  const loggedOut = failureText(error) === LOGIN_AGAIN;
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col items-start gap-4 p-6">
      <ErrorText>{loggedOut ? LOGIN_AGAIN : SCREEN_FAILED}</ErrorText>
      {!loggedOut && (
        <Button type="button" onClick={() => retry()}>
          {SCREEN_RELOAD}
        </Button>
      )}
    </main>
  );
}
