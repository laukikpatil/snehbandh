"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import { cancelPayment, type CancelState } from "./actions";

/** For super admins: cancels a wrong receipt, with a reason. */
export function CancelReceiptForm({ lang, id, dict }: { lang: string; id: string; dict: Dictionary["admin"] }) {
  const [state, action] = useActionState<CancelState, FormData>(cancelPayment.bind(null, lang, id), { attempt: 0 });
  const text = dict.payments;
  const errors: Record<string, string> = dict.errors;
  return (
    <form key={state.attempt} action={action} noValidate className="mt-3 space-y-3">
      {state.result ? (
        <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-3 font-semibold">
          {text.results[state.result]}
        </p>
      ) : null}
      <TextField
        name="reason"
        label={text.cancelReason}
        hint={text.cancelReasonHint}
        multiline
        defaultValue={state.value}
        error={state.error ? (errors[state.error] ?? dict.errors.required) : undefined}
      />
      <PendingButton label={text.cancel} pendingLabel={text.cancelling} variant="secondary" />
    </form>
  );
}
