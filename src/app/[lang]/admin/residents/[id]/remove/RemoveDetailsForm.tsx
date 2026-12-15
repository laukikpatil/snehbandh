"use client";

import { useActionState } from "react";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ConsentBox } from "@/components/forms/ConsentBox";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import type { Dictionary } from "@/i18n/dictionaries";
import { removalReasons } from "@/lib/residents/removalReasons";
import type { RemoveDetailsState } from "../../actions";

type Props = {
  dict: Dictionary["admin"];
  action: (state: RemoveDetailsState, formData: FormData) => Promise<RemoveDetailsState>;
  startReason: string;
};

/** Choose why, tick to confirm, then remove. */
export function RemoveDetailsForm({ dict, action, startReason }: Props) {
  const [state, formAction, pending] = useActionState(action, { attempt: 0, errors: {}, reason: startReason });
  const text = dict.residents.rights;
  const errors: Record<string, string> = dict.errors;
  const reasonError = state.errors.reason ? errors[state.errors.reason] : undefined;
  const confirmError = state.errors.consent ? errors[state.errors.consent] : undefined;
  const items = [
    ...(reasonError ? [{ anchor: optionId("reason", removalReasons[0]), label: text.reasonLegend, message: reasonError }] : []),
    ...(confirmError ? [{ anchor: fieldId("consent"), label: text.confirmLabel, message: confirmError }] : []),
  ];
  return (
    <form key={state.attempt} action={formAction} noValidate className="mt-6 space-y-6">
      {items.length ? <ErrorSummary heading={dict.errorSummary} items={items} /> : null}
      {state.result ? (
        <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-4 font-semibold">
          {text.results[state.result]}
        </p>
      ) : null}
      <ChoiceGroup
        name="reason"
        legend={text.reasonLegend}
        options={removalReasons.map((value) => ({ value, label: text.reasonOptions[value] }))}
        defaultValue={state.reason}
        error={reasonError}
      />
      <ConsentBox label={text.confirmLabel} error={confirmError} defaultChecked={false} />
      <SubmitButton pending={pending} label={text.removeButton} pendingLabel={text.removing} />
    </form>
  );
}
