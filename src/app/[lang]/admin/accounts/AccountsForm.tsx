"use client";

import { useActionState } from "react";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { SelectField } from "@/components/forms/SelectField";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { AccountsFormState } from "./actions";

type Option = { value: string; label: string };

export type FormField =
  | {
      kind: "text";
      name: string;
      label: string;
      hint?: string;
      optional?: boolean;
      type?: "date";
      max?: string;
      numeric?: boolean;
      multiline?: boolean;
    }
  | { kind: "select"; name: string; label: string; hint?: string; options: Option[] }
  | { kind: "choice"; name: string; label: string; options: Option[] }
  | { kind: "hidden"; name: string };

type Props = {
  action: (previous: AccountsFormState, formData: FormData) => Promise<AccountsFormState>;
  fields: FormField[];
  start?: Record<string, string>;
  submit: { label: string; pendingLabel: string };
  text: {
    errorSummary: string;
    errors: Record<string, string>;
    required: string;
    results: Record<NonNullable<AccountsFormState["result"]>, string>;
    optional: string;
    choose: string;
    saved?: string;
    checkFirst?: string;
  };
};

/** One accounts form, built from a list of fields. Keeps what was typed when something is wrong. */
export function AccountsForm({ action, fields, start = {}, submit, text }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle", errors: {}, values: start, attempt: 0 });
  const error = (name: string) => {
    const code = state.errors[name];
    return code ? (text.errors[code] ?? text.required) : undefined;
  };
  const items = fields.flatMap((f) => {
    if (f.kind === "hidden") return [];
    const message = error(f.name);
    const anchor = f.kind === "choice" ? optionId(f.name, f.options[0]?.value ?? "") : fieldId(f.name);
    return message ? [{ anchor, label: f.label, message }] : [];
  });
  const v = state.status === "saved" && Object.keys(state.values).length === 0 ? start : state.values;

  return (
    <form key={state.attempt} action={formAction} noValidate className="mt-4 space-y-6">
      {state.status === "invalid" ? <ErrorSummary heading={text.errorSummary} items={items} /> : null}
      {state.status === "problem" && state.result ? (
        <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-4 font-semibold">
          {text.results[state.result]}
        </p>
      ) : null}
      {state.status === "saved" && text.saved ? (
        <p role="status" className="rounded-xl border-2 border-leaf bg-white p-4 font-semibold">
          {text.saved}
        </p>
      ) : null}
      {fields.map((f) => {
        if (f.kind === "hidden") return <input key={f.name} type="hidden" name={f.name} value={start[f.name] ?? ""} />;
        if (f.kind === "select") {
          return (
            <SelectField
              key={f.name}
              name={f.name}
              label={f.label}
              hint={f.hint}
              options={f.options}
              placeholder={text.choose}
              defaultValue={v[f.name]}
              error={error(f.name)}
            />
          );
        }
        if (f.kind === "choice") {
          return (
            <ChoiceGroup key={f.name} name={f.name} legend={f.label} options={f.options} defaultValue={v[f.name]} error={error(f.name)} />
          );
        }
        return (
          <TextField
            key={f.name}
            name={f.name}
            label={f.label}
            hint={f.hint}
            optionalText={f.optional ? text.optional : undefined}
            type={f.type}
            max={f.max}
            inputMode={f.numeric ? "numeric" : undefined}
            multiline={f.multiline}
            autoComplete="off"
            defaultValue={v[f.name]}
            error={error(f.name)}
          />
        );
      })}
      {text.checkFirst ? <p className="text-lg">{text.checkFirst}</p> : null}
      <SubmitButton pending={pending} label={submit.label} pendingLabel={submit.pendingLabel} />
    </form>
  );
}
