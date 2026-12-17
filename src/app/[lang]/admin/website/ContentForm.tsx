"use client";

import { useActionState } from "react";
import { CheckboxField } from "@/components/forms/CheckboxField";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import type { ContentFormState } from "./actions";

export type ContentField = {
  name: string;
  label: string;
  hint?: string;
  optional?: boolean;
  kind?: "text" | "tel" | "email" | "number" | "long" | "checkbox" | "choice" | "date" | "time";
  options?: { value: string; label: string }[];
};

type Props = {
  dict: Dictionary["admin"];
  action: (state: ContentFormState, formData: FormData) => Promise<ContentFormState>;
  fields: ContentField[];
  start: Record<string, string>;
  saveLabel: string;
};

/** A form for website content: fields, error box, "saved" message and save button. */
export function ContentForm({ dict, action, fields, start, saveLabel }: Props) {
  const initial: ContentFormState = { status: "idle", errors: {}, values: start, attempt: 0 };
  const [state, formAction, pending] = useActionState(action, initial);
  const text = dict.website;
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
      {state.status === "saved" ? (
        <p role="status" className="rounded-xl border-2 border-leaf bg-white p-4 font-semibold">
          {text.saved}
        </p>
      ) : null}
      {fields.map((f) => {
        if (f.kind === "checkbox") {
          return <CheckboxField key={f.name} name={f.name} label={f.label} hint={f.hint} defaultChecked={v[f.name] === "yes"} />;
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
            />
          );
        }
        return (
          <TextField
            key={f.name}
            name={f.name}
            label={f.label}
            hint={f.hint}
            optionalText={f.optional ? text.optional : undefined}
            multiline={f.kind === "long"}
            type={f.kind === "email" || f.kind === "tel" || f.kind === "date" || f.kind === "time" ? f.kind : "text"}
            inputMode={f.kind === "tel" ? "tel" : f.kind === "number" ? "numeric" : undefined}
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
