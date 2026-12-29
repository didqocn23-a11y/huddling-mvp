"use client";

import { useFormAction } from "@/lib/use-form-action";
import { useState } from "react";
import { formatKoreanDate } from "@/lib/dates";
import {
  guardianNoReplyNotice,
  guardianUnpaidNotice,
  SAMPLE_NO_REPLY_PARTIAL_TITLE,
  SAMPLE_NO_REPLY_TITLE,
} from "@/lib/messages";
import { saveSampleConsent, type SimpleState } from "./guardian-actions";
import { ErrorText } from "@/components/ui";

type Props = {
  elderId: string;
  elderName: string;
  days: number;
  payment: { d0: string; institution: string; itemName: string };
  isExample: boolean;
  hideItemName: boolean;
  sampleConsentDate: string | null;
};

const initialState: SimpleState = { status: "idle" };

// 지정인에게 갈 문자 견본을 어르신께 보여 드리고 동의를 받는다.
export function SampleConsent(props: Props) {
  const [state, formAction, pending] = useFormAction(
    saveSampleConsent.bind(null, props.elderId),
    initialState,
  );
  const [hide, setHide] = useState(props.hideItemName);
  const changedAfterConsent =
    props.sampleConsentDate !== null && hide !== props.hideItemName;

  const sample = guardianUnpaidNotice({
    elderName: props.elderName,
    ...props.payment,
    hideItemName: hide,
    days: props.days,
  });

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <p className="text-sm text-gray-600">
        지정인에게는 이렇게 가요. 어르신께 그대로 보여 드리고 여쭤 주세요.
      </p>
      <pre
        data-testid="guardian-sample"
        className="whitespace-pre-wrap rounded bg-gray-100 p-2 font-sans text-sm"
      >
        {sample}
      </pre>
      {/* S18: 답이 오래 없을 때 가는 문자도 함께 보여 드린다. 동의는 하나로 (12/23 UX 검토) */}
      <p className="text-sm text-gray-600">{SAMPLE_NO_REPLY_TITLE}</p>
      <pre
        data-testid="guardian-sample-no-reply"
        className="whitespace-pre-wrap rounded bg-gray-100 p-2 font-sans text-sm"
      >
        {guardianNoReplyNotice(props.elderName, props.days - 1)}
      </pre>
      {/* 하나만 답하고 닫으셨을 때 남은 돈으로 가는 문자 (12/28) */}
      <p className="text-sm text-gray-600">{SAMPLE_NO_REPLY_PARTIAL_TITLE}</p>
      <pre
        data-testid="guardian-sample-no-reply-partial"
        className="whitespace-pre-wrap rounded bg-gray-100 p-2 font-sans text-sm"
      >
        {guardianNoReplyNotice(props.elderName, props.days - 1, true)}
      </pre>
      {props.isExample && (
        <p className="text-sm text-gray-600">
          {
            "(예시예요. 위 '꼬박꼬박 나가는 돈'에 항목을 먼저 넣어 주세요. 실제 항목으로 만든 견본에 동의를 받아야 해요.)"
          }
        </p>
      )}

      <label className="flex gap-2">
        <input
          type="checkbox"
          name="hide_item_name"
          checked={hide}
          onChange={(e) => setHide(e.target.checked)}
        />
        항목 이름 빼기
      </label>

      <p data-testid="sample-consent-status">
        견본 동의:{" "}
        {props.sampleConsentDate ? (
          <span className="font-medium">
            {formatKoreanDate(props.sampleConsentDate)} 동의하심
          </span>
        ) : (
          <span className="text-gray-600">아직 동의 전</span>
        )}
      </p>
      {changedAfterConsent && (
        <p className="text-sm">
          견본이 바뀌어요. 저장하면 동의를 다시 받아야 해요.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          name="intent"
          value="save"
          disabled={pending}
          className="rounded border border-gray-400 px-3 py-1 disabled:opacity-50"
        >
          항목 이름 빼기 저장
        </button>
        <button
          type="submit"
          name="intent"
          value="consent"
          disabled={pending || props.isExample}
          className="inline-flex min-h-11 items-center rounded-[10px] bg-ink px-4 py-2 text-white disabled:opacity-50"
        >
          어르신이 견본에 동의하심
        </button>
      </div>
      {state.status === "error" && <ErrorText>{state.message}</ErrorText>}
    </form>
  );
}
