import { HONEYPOT_FIELD, type FormState, type SubmitResult } from "./formState";

/** Reads the named fields from a submitted form as plain text (missing fields become ""). */
export function readForm(formData: FormData, fields: readonly string[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of fields) {
    const value = formData.get(field);
    values[field] = typeof value === "string" ? value : "";
  }
  return values;
}

/**
 * Runs one form submission. A filled-in hidden spam field is treated as sent
 * without doing anything, so spam programs learn nothing.
 */
export async function runForm(
  previous: FormState,
  formData: FormData,
  fields: readonly string[],
  submit: (values: Record<string, string>) => Promise<SubmitResult>,
): Promise<FormState> {
  const values = readForm(formData, fields);
  const attempt = previous.attempt + 1;
  const honeypot = formData.get(HONEYPOT_FIELD);
  if (typeof honeypot === "string" && honeypot.trim() !== "") {
    return { status: "sent", errors: {}, values, attempt };
  }
  const result = await submit(values);
  if (result.status === "sent") {
    return { status: "sent", errors: {}, values, attempt, whatsappText: result.whatsappText };
  }
  return {
    status: result.status,
    errors: result.status === "invalid" ? result.errors : {},
    values,
    attempt,
  };
}
