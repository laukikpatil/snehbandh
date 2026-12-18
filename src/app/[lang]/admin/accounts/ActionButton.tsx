"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import type { ApproveState } from "./billActions";

type Props = {
  /** A server action already bound to what it acts on (e.g. approve this payment). */
  action: (previous: ApproveState) => Promise<ApproveState>;
  label: string;
  pendingLabel: string;
  results: Record<NonNullable<ApproveState["result"]>, string>;
  variant?: "primary" | "secondary";
};

/** One button that does one thing (approve, stop using), and says if it could not. */
export function ActionButton({ action, label, pendingLabel, results, variant = "primary" }: Props) {
  const [state, formAction] = useActionState(action, { attempt: 0 });
  return (
    <form action={formAction}>
      <PendingButton label={label} pendingLabel={pendingLabel} variant={variant} />
      {state.result ? (
        <p role="alert" className="mt-2 font-semibold">
          {results[state.result]}
        </p>
      ) : null}
    </form>
  );
}
