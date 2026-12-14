"use client";

import { useActionState } from "react";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import { addStaffMember, type AddStaffState } from "./actions";

const initial: AddStaffState = { status: "idle", errors: {}, values: {}, attempt: 0 };

export function AddStaffForm({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const [state, action, pending] = useActionState(addStaffMember.bind(null, lang), initial);
  const text = dict.staff;
  const errors: Record<string, string> = dict.errors;
  const error = (name: string) => {
    const code = state.errors[name];
    return code ? (errors[code] ?? dict.errors.required) : undefined;
  };
  const fields = [
    { name: "name", label: text.name, anchor: fieldId("name") },
    { name: "email", label: text.email, anchor: fieldId("email") },
    { name: "role", label: text.role, anchor: optionId("role", "staff") },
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
      {state.status === "saved" && state.addedName ? (
        <p role="status" className="rounded-xl border-2 border-leaf bg-white p-4 font-semibold">
          {text.added.replace("{name}", state.addedName)}
        </p>
      ) : null}
      <TextField name="name" label={text.name} autoComplete="off" defaultValue={v.name} error={error("name")} />
      <TextField
        name="email"
        label={text.email}
        type="email"
        autoComplete="off"
        hint={text.emailHint}
        defaultValue={v.email}
        error={error("email")}
      />
      <ChoiceGroup
        name="role"
        legend={text.role}
        defaultValue={v.role ?? "staff"}
        error={error("role")}
        options={[
          { value: "staff", label: dict.roles.staff, hint: text.roleHints.staff },
          { value: "super_admin", label: dict.roles.super_admin, hint: text.roleHints.super_admin },
        ]}
      />
      <SubmitButton pending={pending} label={text.add} pendingLabel={text.adding} />
    </form>
  );
}
