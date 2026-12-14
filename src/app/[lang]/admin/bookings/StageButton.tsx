"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import { changeBookingStage, type StageState } from "./actions";

type Props = {
  lang: string;
  id: string;
  stage: "checked_in" | "cancelled" | "checked_out";
  label: string;
  savingLabel: string;
  results: Record<NonNullable<StageState["result"]>, string>;
  primary?: boolean;
};

/** Check in, check out or cancel, with any problem shown next to the button. */
export function StageButton({ lang, id, stage, label, savingLabel, results, primary }: Props) {
  const [state, action] = useActionState(changeBookingStage.bind(null, lang, id, stage), { attempt: 0 });
  return (
    <form action={action}>
      <PendingButton label={label} pendingLabel={savingLabel} variant={primary ? "primary" : "secondary"} />
      {state.result ? (
        <p role="alert" className="mt-2 font-semibold">
          {results[state.result]}
        </p>
      ) : null}
    </form>
  );
}
