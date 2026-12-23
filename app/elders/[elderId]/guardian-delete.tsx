"use client";

import { useState } from "react";
import { Button, ErrorText } from "@/components/ui";
import { useAction } from "@/lib/use-action";
import {
  GUARDIAN_DELETE,
  GUARDIAN_DELETE_CANCEL,
  GUARDIAN_DELETE_CONFIRM,
  guardianDeleteWarn,
} from "@/lib/messages";
import { deleteGuardian } from "./guardian-actions";

// 지정인 한 명 빼기 (12/23 보안 검토). 한 번 더 묻고 지운다 (가이드라인 2-5).
export function GuardianDelete({ guardianId, name }: { guardianId: string; name: string }) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="self-start text-sm text-gray-600 underline"
      >
        {GUARDIAN_DELETE}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded border border-gray-300 p-2 text-sm">
      <p>{guardianDeleteWarn(name)}</p>
      <div className="flex gap-2">
        <Button
          type="button"
          disabled={busy}
          onClick={async () => {
            const result = await run(() => deleteGuardian(guardianId));
            if (result.status !== "error") setAsking(false);
          }}
        >
          {GUARDIAN_DELETE_CONFIRM}
        </Button>
        <Button variant="secondary" type="button" disabled={busy} onClick={() => setAsking(false)}>
          {GUARDIAN_DELETE_CANCEL}
        </Button>
      </div>
      {error && <ErrorText small>{error}</ErrorText>}
    </div>
  );
}
