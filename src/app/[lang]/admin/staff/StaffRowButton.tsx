"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import { changeStaffMember, type RowChangeState, type StaffChange } from "./actions";

type Props = {
  lang: string;
  id: string;
  change: StaffChange;
  label: string;
  savingLabel: string;
  results: Record<NonNullable<RowChangeState["result"]>, string>;
};

/** One change to one staff member, with any problem shown right next to it. */
export function StaffRowButton({ lang, id, change, label, savingLabel, results }: Props) {
  const [state, action] = useActionState(changeStaffMember.bind(null, lang, id, change), { attempt: 0 });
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
