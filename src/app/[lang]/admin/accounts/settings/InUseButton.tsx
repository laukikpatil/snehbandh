"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import { toggleInUse, type ToggleState } from "../actions";

type Props = {
  lang: string;
  table: "account" | "category";
  id: string;
  active: boolean;
  label: string;
  savingLabel: string;
  results: Record<NonNullable<ToggleState["result"]>, string>;
};

/** Stops using an account or kind of money, or uses it again. */
export function InUseButton({ lang, table, id, active, label, savingLabel, results }: Props) {
  const [state, action] = useActionState(toggleInUse.bind(null, lang, table, id, active), { attempt: 0 });
  return (
    <form action={action}>
      <PendingButton label={label} pendingLabel={savingLabel} variant="secondary" />
      {state.result ? (
        <p role="alert" className="mt-2 font-semibold">
          {results[state.result]}
        </p>
      ) : null}
    </form>
  );
}
