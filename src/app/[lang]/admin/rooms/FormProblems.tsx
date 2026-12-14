"use client";

import { ErrorSummary } from "@/components/forms/ErrorSummary";
import type { Dictionary } from "@/i18n/dictionaries";
import type { RoomFormState } from "./actions";

/** The error box at the top of a room or room type form. */
export function FormProblems({
  state,
  dict,
  fields,
}: {
  state: RoomFormState;
  dict: Dictionary["admin"];
  fields: { name: string; label: string; anchor: string }[];
}) {
  const errors: Record<string, string> = dict.errors;
  if (state.status === "problem" && state.result) {
    return (
      <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-4 font-semibold">
        {dict.rooms.results[state.result]}
      </p>
    );
  }
  if (state.status !== "invalid") return null;
  const items = fields.flatMap((field) => {
    const code = state.errors[field.name];
    return code ? [{ anchor: field.anchor, label: field.label, message: errors[code] ?? dict.errors.required }] : [];
  });
  return <ErrorSummary heading={dict.errorSummary} items={items} />;
}

/** The message for one field, if it has a problem. */
export function fieldError(state: RoomFormState, dict: Dictionary["admin"], name: string): string | undefined {
  const code = state.errors[name];
  const errors: Record<string, string> = dict.errors;
  return code ? (errors[code] ?? dict.errors.required) : undefined;
}
