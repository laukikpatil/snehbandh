"use client";

import { useActionState } from "react";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import { savePayment, type PaymentFormState } from "./actions";

type Props = {
  lang: string;
  dict: Dictionary["admin"];
  bookingId: string;
  start: { paidOn: string; payerName: string };
};

/** Records one payment; saving issues its numbered receipt. */
export function PaymentForm({ lang, dict, bookingId, start }: Props) {
  const initial: PaymentFormState = { status: "idle", errors: {}, values: start, attempt: 0 };
  const [state, action, pending] = useActionState(savePayment.bind(null, lang, bookingId), initial);
  const text = dict.payments;
  const errors: Record<string, string> = dict.errors;
  const error = (name: string) => {
    const code = state.errors[name];
    return code ? (errors[code] ?? dict.errors.required) : undefined;
  };
  const methods = (["upi", "bank", "cash"] as const).map((value) => ({ value, label: text.methods[value] }));
  const fields = [
    { name: "amount", label: text.amount, anchor: fieldId("amount") },
    { name: "method", label: text.method, anchor: optionId("method", "upi") },
    { name: "reference", label: text.reference, anchor: fieldId("reference") },
    { name: "paidOn", label: text.paidOn, anchor: fieldId("paidOn") },
    { name: "payerName", label: text.payerName, anchor: fieldId("payerName") },
    { name: "covers", label: text.covers, anchor: fieldId("covers") },
  ];
  const items = fields.flatMap((f) => {
    const message = error(f.name);
    return message ? [{ anchor: f.anchor, label: f.label, message }] : [];
  });
  const v = state.values;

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
        defaultValue={v.amount}
        error={error("amount")}
      />
      <ChoiceGroup name="method" legend={text.method} options={methods} defaultValue={v.method} error={error("method")} />
      <TextField
        name="reference"
        label={text.reference}
        hint={text.referenceHint}
        optionalText={text.optional}
        autoComplete="off"
        defaultValue={v.reference}
        error={error("reference")}
      />
      <TextField name="paidOn" label={text.paidOn} type="date" max={start.paidOn} defaultValue={v.paidOn} error={error("paidOn")} />
      <TextField
        name="payerName"
        label={text.payerName}
        hint={text.payerHint}
        autoComplete="off"
        defaultValue={v.payerName}
        error={error("payerName")}
      />
      <TextField
        name="covers"
        label={text.covers}
        hint={text.coversHint}
        optionalText={text.optional}
        autoComplete="off"
        defaultValue={v.covers}
        error={error("covers")}
      />
      <p className="text-lg">{text.checkFirst}</p>
      <SubmitButton pending={pending} label={text.save} pendingLabel={text.saving} />
    </form>
  );
}
