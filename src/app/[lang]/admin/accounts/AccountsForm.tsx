"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckboxField } from "@/components/forms/CheckboxField";
import { CheckboxGroup } from "@/components/forms/CheckboxGroup";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { describedBy, fieldId, optionId } from "@/components/forms/fieldIds";
import { FieldMessages } from "@/components/forms/FieldMessages";
import { withSmallerPhoto } from "@/components/forms/shrinkPhoto";
import { SelectField } from "@/components/forms/SelectField";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { AccountsFormState } from "./actions";

type Option = { value: string; label: string };

/** Show a field only while a choice field has this value (e.g. payment details when "paid now"). */
type ShowWhen = { showWhen?: { field: string; value: string } };

export type FormField = (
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
  /** Tick boxes; the ticked values come back joined with commas. */
  | { kind: "ticks"; name: string; label: string; hint?: string; options: Option[] }
  | { kind: "hidden"; name: string }
  | { kind: "photo"; name: string; label: string; hint?: string; optional?: boolean }
  /** Any other file, sent as it is (e.g. a bank statement). */
  | { kind: "file"; name: string; label: string; hint?: string; accept: string }
  | { kind: "heading"; name: string; label: string }
  /** A tick box shown only when the form comes back with a warning (e.g. "record it anyway"). */
  | { kind: "confirm"; name: string; label: string }
) &
  ShowWhen;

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
  const form = useRef<HTMLFormElement>(null);
  const hasPhoto = fields.some((f) => f.kind === "photo");
  const hasFile = hasPhoto || fields.some((f) => f.kind === "file");
  const watched = new Set(fields.flatMap((f) => (f.showWhen ? [f.showWhen.field] : [])));
  const [choices, setChoices] = useState<Record<string, string>>(() =>
    Object.fromEntries([...watched].map((name) => [name, start[name] ?? ""])),
  );
  // A form with a file is not rebuilt after each try (that would lose the chosen
  // file), so it is emptied here once saved. (File forms that stay on the page
  // after saving have no show-when fields.)
  useEffect(() => {
    if (hasFile && state.status === "saved") form.current?.reset();
  }, [hasFile, state.status, state.attempt]);
  const shown = (f: FormField) => !f.showWhen || choices[f.showWhen.field] === f.showWhen.value;

  function watch(event: FormEvent<HTMLFormElement>) {
    const target = event.target as HTMLInputElement;
    if (watched.has(target.name)) setChoices((c) => ({ ...c, [target.name]: target.value }));
  }

  async function sendWithPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = await withSmallerPhoto(event.currentTarget);
    startTransition(() => formAction(data));
  }
  const error = (name: string) => {
    const code = state.errors[name];
    return code ? (text.errors[code] ?? text.required) : undefined;
  };
  const items = fields.flatMap((f) => {
    if (f.kind === "hidden" || f.kind === "heading" || f.kind === "confirm" || !shown(f)) return [];
    const message = error(f.name);
    const anchor = f.kind === "choice" || f.kind === "ticks" ? optionId(f.name, f.options[0]?.value ?? "") : fieldId(f.name);
    return message ? [{ anchor, label: f.label, message }] : [];
  });
  const v = state.status === "saved" && Object.keys(state.values).length === 0 ? start : state.values;

  return (
    <form
      ref={form}
      key={hasFile ? "file" : state.attempt}
      action={hasPhoto ? undefined : formAction}
      onSubmit={hasPhoto ? sendWithPhoto : undefined}
      onChange={watch}
      noValidate
      className="mt-4 space-y-6"
    >
      {state.status === "invalid" ? <ErrorSummary heading={text.errorSummary} items={items} /> : null}
      {state.status === "problem" && state.result ? (
        <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-4 font-semibold">
          {text.results[state.result]}
        </p>
      ) : null}
      {state.status === "saved" && (state.savedText ?? text.saved) ? (
        <p role="status" className="rounded-xl border-2 border-leaf bg-white p-4 font-semibold">
          {state.savedText ?? text.saved}
        </p>
      ) : null}
      {state.warning ? (
        <div role="alert" className="rounded-xl border-4 border-saffron bg-white p-4">
          <h2 className="text-xl font-bold">{state.warning.heading}</h2>
          <p className="mt-2 text-lg">{state.warning.text}</p>
          <ul className="mt-2">
            {state.warning.links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {fields.map((f) => {
        if (!shown(f)) return null;
        if (f.kind === "heading") {
          return (
            <h2 key={f.name} className="text-2xl font-bold text-leaf-dark">
              {f.label}
            </h2>
          );
        }
        if (f.kind === "confirm") {
          return state.warning ? <CheckboxField key={f.name} name={f.name} label={f.label} defaultChecked={false} /> : null;
        }
        if (f.kind === "photo" || f.kind === "file") {
          const message = error(f.name);
          return (
            <div key={f.name}>
              <label htmlFor={fieldId(f.name)} className="block text-lg font-semibold">
                {f.label} {f.kind === "photo" && f.optional ? <span className="font-normal text-ink-soft">{text.optional}</span> : null}
              </label>
              <FieldMessages name={f.name} hint={f.hint} error={message} />
              <input
                id={fieldId(f.name)}
                name={f.name}
                type="file"
                accept={f.kind === "file" ? f.accept : "image/*"}
                aria-invalid={message ? true : undefined}
                aria-describedby={describedBy(f.name, f.hint, message)}
                className="mt-2 block min-h-12 w-full rounded-lg border-2 border-ink-soft bg-white p-2 text-lg file:mr-3 file:min-h-10 file:rounded file:border-0 file:bg-leaf file:px-4 file:font-semibold file:text-white"
              />
            </div>
          );
        }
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
        if (f.kind === "ticks") {
          return (
            <CheckboxGroup
              key={f.name}
              name={f.name}
              legend={f.label}
              hint={f.hint}
              options={f.options}
              checked={(v[f.name] ?? "").split(",")}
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
