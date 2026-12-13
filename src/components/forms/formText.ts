import type { Dictionary } from "@/i18n/dictionaries";
import type { FormState } from "@/lib/forms/formState";
import type { SummaryItem } from "./ErrorSummary";

export type FormsText = Dictionary["forms"];

/** The plain-language message for an error code. */
export function errorText(code: string | undefined, forms: FormsText): string | undefined {
  if (!code) return undefined;
  const messages: Record<string, string> = forms.errors;
  return messages[code] ?? forms.errors.required;
}

/** The error summary list, in the order the fields appear on the form. */
export function summaryItems(
  state: FormState,
  fields: { name: string; label: string; anchor: string }[],
  forms: FormsText,
): SummaryItem[] {
  return fields.flatMap(({ name, label, anchor }) => {
    const message = errorText(state.errors[name], forms);
    return message ? [{ anchor, label, message }] : [];
  });
}
