"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import type { InboxKind } from "@/lib/inbox/statuses";
import { changeStatus, type InboxActionState } from "./actions";

type Props = {
  lang: string;
  kind: InboxKind;
  id: string;
  status: string;
  label: string;
  dict: Dictionary["admin"];
  /** Declining an enquiry asks for an optional reason. */
  withReason?: boolean;
  primary?: boolean;
};

/** One "what happened" button, with any problem shown next to it. */
export function StatusButton({ lang, kind, id, status, label, dict, withReason, primary }: Props) {
  const [state, action] = useActionState<InboxActionState, FormData>(
    changeStatus.bind(null, lang, kind, id, status),
    { attempt: 0 },
  );
  const text = dict.inbox;
  const errors: Record<string, string> = dict.errors;
  return (
    <form action={action} className={withReason ? "w-full space-y-3 rounded-xl border-2 border-sand bg-white p-4" : undefined}>
      {withReason ? (
        <TextField
          name="reason"
          label={text.declineReason}
          hint={text.declineReasonHint}
          optionalText={dict.rooms.optional}
          multiline
          defaultValue={state.value}
          error={state.error ? (errors[state.error] ?? dict.errors.required) : undefined}
        />
      ) : null}
      <PendingButton label={label} pendingLabel={text.saving} variant={primary ? "primary" : "secondary"} />
      {state.result ? (
        <p role="alert" className="mt-2 font-semibold">
          {text.results[state.result]}
        </p>
      ) : null}
    </form>
  );
}
