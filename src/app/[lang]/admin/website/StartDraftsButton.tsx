"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import { startFaqFromDrafts, type DraftsState } from "./actions";

/** Copies the draft questions into the database so staff can correct them. */
export function StartDraftsButton({ lang, label, pendingLabel, results }: {
  lang: string;
  label: string;
  pendingLabel: string;
  results: Record<NonNullable<DraftsState["result"]>, string>;
}) {
  const [state, action] = useActionState(startFaqFromDrafts.bind(null, lang), { attempt: 0 });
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
