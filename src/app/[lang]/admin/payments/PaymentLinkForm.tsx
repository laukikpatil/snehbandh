"use client";

import { useActionState } from "react";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import { makePaymentLink, type LinkFormState } from "./linkActions";

type Props = { lang: string; dict: Dictionary["admin"]; bookingId: string };

/** Makes a Razorpay payment link for an amount on this booking. */
export function PaymentLinkForm({ lang, dict, bookingId }: Props) {
  const initial: LinkFormState = { status: "idle", errors: {}, values: {}, attempt: 0 };
  const [state, action, pending] = useActionState(makePaymentLink.bind(null, lang, bookingId), initial);
  const text = dict.paymentLinks;
  const errors: Record<string, string> = dict.errors;
  const error = (name: string) => {
    const code = state.errors[name];
    return code ? (errors[code] ?? dict.errors.required) : undefined;
  };
  const fields = [
    { name: "amount", label: text.amount },
    { name: "covers", label: text.covers },
  ];
  const items = fields.flatMap((f) => {
    const message = error(f.name);
    return message ? [{ anchor: fieldId(f.name), label: f.label, message }] : [];
  });

  return (
    <form key={state.attempt} action={action} noValidate className="mt-4 space-y-6">
      {state.status === "invalid" ? <ErrorSummary heading={dict.errorSummary} items={items} /> : null}
      {state.status === "problem" && state.result ? (
        <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-4 font-semibold">
          {text.results[state.result]}
        </p>
      ) : null}
      <TextField
        name="amount"
        label={text.amount}
        hint={text.amountHint}
        inputMode="numeric"
        autoComplete="off"
        defaultValue={state.values.amount}
        error={error("amount")}
      />
      <TextField
        name="covers"
        label={text.covers}
        hint={text.coversHint}
        optionalText={text.optional}
        autoComplete="off"
        defaultValue={state.values.covers}
        error={error("covers")}
      />
      <SubmitButton pending={pending} label={text.save} pendingLabel={text.saving} />
    </form>
  );
}
