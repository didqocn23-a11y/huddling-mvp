"use client";

import { useState } from "react";
import { Button, ErrorText } from "@/components/ui";
import { useAction } from "@/lib/use-action";
import {
  DELETE_CANCEL,
  GUARDIAN_DELETE,
  GUARDIAN_NONE_NOTE,
  guardianDeleteConfirm,
  guardianDeleteWarn,
} from "@/lib/messages";
import { deleteGuardian } from "./guardian-actions";

// 지정인 한 명 빼기 (12/23 보안 검토). 한 번 더 묻고 지운다 (가이드라인 2-5).
// last: 마지막 지정인이면 그 뒤 어떻게 되는지 한 줄 더 (가이드라인 2-9)
export function GuardianDelete({
  guardianId,
  name,
  last,
}: {
  guardianId: string;
  name: string;
  last: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="mt-2 self-end text-sm text-gray-700 underline"
      >
        {GUARDIAN_DELETE}
      </button>
    );
  }

  return (
    <div className="mt-2 flex flex-col gap-2 rounded border border-gray-300 p-2 text-sm">
      <p>{guardianDeleteWarn(name)}</p>
      {last && <p>{GUARDIAN_NONE_NOTE}</p>}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          type="button"
          disabled={busy}
          onClick={() => setAsking(false)}
        >
          {DELETE_CANCEL}
        </Button>
        <Button
          type="button"
          disabled={busy}
          onClick={async () => {
            const result = await run(() => deleteGuardian(guardianId));
            if (result.status !== "error") setAsking(false);
          }}
        >
          {guardianDeleteConfirm(name)}
        </Button>
      </div>
      {error && <ErrorText small>{error}</ErrorText>}
    </div>
  );
}
