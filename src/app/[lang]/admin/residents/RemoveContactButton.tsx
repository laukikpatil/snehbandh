"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import { removeContact, type RemoveState } from "./actions";

type Props = {
  lang: string;
  residentId: string;
  contactId: string;
  label: string;
  pendingLabel: string;
  results: Record<NonNullable<RemoveState["result"]>, string>;
};

/** Removes an emergency contact from the record (it is kept, hidden, for the change log). */
export function RemoveContactButton({ lang, residentId, contactId, label, pendingLabel, results }: Props) {
  const [state, action] = useActionState(removeContact.bind(null, lang, residentId, contactId), { attempt: 0 });
  return (
    <form action={action} className="mt-6">
      <PendingButton label={label} pendingLabel={pendingLabel} variant="secondary" />
      {state.result ? (
        <p role="alert" className="mt-2 font-semibold">
          {results[state.result]}
        </p>
      ) : null}
    </form>
  );
}
