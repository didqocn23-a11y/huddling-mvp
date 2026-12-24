"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteElder } from "../delete-actions";
import { Button, ErrorText, INPUT_CLASS } from "@/components/ui";
import {
  DELETE_BUTTON,
  DELETE_CANCEL,
  DELETE_CONFIRM,
  DELETE_METRICS_NOTE,
  DELETE_SECTION,
  DELETE_WORKING,
  deleteNameLabel,
  deleteWarning,
} from "@/lib/messages";
import { useAction } from "@/lib/use-action";

// 기록 전부 지우기 (S22). 화면 맨 아래 따로 떨어진 칸. 되돌릴 수 없어서
// 누르면 그 자리에서 확인 칸이 펼쳐지고, 부르는 이름을 직접 써야 지워진다 (12/22 UX 검토).
export function DeleteElder({
  elderId,
  callName,
}: {
  elderId: string;
  callName: string;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const { busy, error, run, clearError } = useAction();
  const router = useRouter();

  return (
    <section
      className="mt-8 flex flex-col gap-2 border-t border-gray-300 pt-4"
      data-testid="delete-elder"
    >
      <h2 className="font-bold">{DELETE_SECTION}</h2>
      {!open ? (
        <div>
          <Button
            variant="secondary"
            type="button"
            onClick={() => setOpen(true)}
          >
            {DELETE_BUTTON}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded border-2 border-black p-3">
          <p className="font-bold">{deleteWarning(callName)}</p>
          <p className="text-sm">{DELETE_METRICS_NOTE}</p>
          <label className="flex flex-col gap-1">
            {deleteNameLabel(callName)}
            <input
              className={INPUT_CLASS}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                clearError();
              }}
              autoComplete="off"
            />
          </label>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              type="button"
              onClick={() => {
                setOpen(false);
                setTyped("");
                clearError();
              }}
            >
              {DELETE_CANCEL}
            </Button>
            <Button
              type="button"
              disabled={busy || typed.trim() === ""}
              onClick={async () => {
                const result = await run(() => deleteElder(elderId, typed));
                // 이름은 주소에 싣지 않는다 (브라우저 기록에 남음)
                if (result.status === "deleted")
                  router.replace("/elders?deleted=1");
              }}
            >
              {busy ? DELETE_WORKING : DELETE_CONFIRM}
            </Button>
          </div>
          {error && <ErrorText small>{error}</ErrorText>}
        </div>
      )}
    </section>
  );
}
