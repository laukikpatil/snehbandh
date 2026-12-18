"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import { approvePayment, type ApproveState } from "../../billActions";

type Props = {
  lang: string;
  id: string;
  label: string;
  pendingLabel: string;
  results: Record<NonNullable<ApproveState["result"]>, string>;
};

/** A super admin approves a payment waiting for approval. */
export function ApproveButton({ lang, id, label, pendingLabel, results }: Props) {
  const [state, action] = useActionState(approvePayment.bind(null, lang, id), { attempt: 0 });
  return (
    <form action={action}>
      <PendingButton label={label} pendingLabel={pendingLabel} />
      {state.result ? (
        <p role="alert" className="mt-2 font-semibold">
          {results[state.result]}
        </p>
      ) : null}
    </form>
  );
}
