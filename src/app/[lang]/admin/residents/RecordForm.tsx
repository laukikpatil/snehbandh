"use client";

import { useActionState } from "react";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ConsentBox } from "@/components/forms/ConsentBox";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import type { RecordFormState } from "./actions";

export type RecordField = {
  name: string;
  label: string;
  hint?: string;
  optional?: boolean;
  kind?: "text" | "long" | "tel" | "date" | "choice" | "consent";
  options?: { value: string; label: string }[];
  max?: string;
};

type Props = {
  dict: Dictionary["admin"];
  action: (state: RecordFormState, formData: FormData) => Promise<RecordFormState>;
  fields: RecordField[];
  start: Record<string, string>;
  saveLabel: string;
  /** Shown just before a consent tick box: the words the resident agrees to. */
  consent?: { heading: string; intro: string; text: string; draftNote: string };
};

/** A resident or contact form: error box, fields, and save button. */
export function RecordForm({ dict, action, fields, start, saveLabel, consent }: Props) {
  const initial: RecordFormState = { status: "idle", errors: {}, values: start, attempt: 0 };
  const [state, formAction, pending] = useActionState(action, initial);
  const text = dict.residents;
  const errors: Record<string, string> = dict.errors;
  const error = (name: string) => {
    const code = state.errors[name];
    return code ? (errors[code] ?? dict.errors.required) : undefined;
  };
  const items = fields.flatMap((f) => {
    const message = error(f.name);
    const anchor = f.kind === "choice" ? optionId(f.name, f.options?.[0]?.value ?? "") : fieldId(f.name);
    return message ? [{ anchor, label: f.label, message }] : [];
  });
  const v = state.values;

  return (
    <form key={state.attempt} action={formAction} noValidate className="mt-6 space-y-6">
      {state.status === "invalid" ? <ErrorSummary heading={dict.errorSummary} items={items} /> : null}
      {state.status === "problem" && state.result ? (
        <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-4 font-semibold">
          {text.results[state.result]}
        </p>
      ) : null}
      {fields.map((f) => {
        if (f.kind === "consent" && consent) {
          return (
            <section key={f.name} aria-labelledby="consent-heading" className="space-y-3">
              <h2 id="consent-heading" className="text-2xl font-bold text-leaf-dark">
                {consent.heading}
              </h2>
              <p>{consent.intro}</p>
              <blockquote className="rounded-xl border-2 border-dashed border-saffron bg-white p-4">
                <p className="mb-2 inline-block rounded bg-sand px-2 text-base font-semibold">{consent.draftNote}</p>
                <p>{consent.text}</p>
              </blockquote>
              <ConsentBox label={f.label} error={error(f.name)} defaultChecked={v[f.name] === "yes"} />
            </section>
          );
        }
        if (f.kind === "choice") {
          return (
            <ChoiceGroup
              key={f.name}
              name={f.name}
              legend={f.label}
              options={f.options ?? []}
              defaultValue={v[f.name]}
              error={error(f.name)}
              optionalText={f.optional ? dict.website.optional : undefined}
            />
          );
        }
        return (
          <TextField
            key={f.name}
            name={f.name}
            label={f.label}
            hint={f.hint}
            optionalText={f.optional ? dict.website.optional : undefined}
            type={f.kind === "tel" ? "tel" : f.kind === "date" ? "date" : "text"}
            inputMode={f.kind === "tel" ? "tel" : undefined}
            max={f.max}
            multiline={f.kind === "long"}
            autoComplete="off"
            defaultValue={v[f.name]}
            error={error(f.name)}
          />
        );
      })}
      <SubmitButton pending={pending} label={saveLabel} pendingLabel={text.saving} />
    </form>
  );
}
