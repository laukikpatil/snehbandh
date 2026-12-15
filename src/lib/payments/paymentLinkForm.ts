import { z } from "zod";

// Checking the "make a payment link" form. Error codes are looked up in
// admin.errors; the database checks the amount again.

const linkSchema = z.object({
  amount: z
    .string()
    .trim()
    .min(1, "required")
    .transform((value) => value.replace(/[₹,\s]/g, ""))
    .refine((value) => /^\d{1,6}$/.test(value) && Number(value) >= 1 && Number(value) <= 500_000, "linkAmountInvalid")
    .transform(Number),
  covers: z
    .string()
    .trim()
    .max(100, "tooLong")
    .transform((value) => (value === "" ? null : value)),
});

export type LinkRequest = z.output<typeof linkSchema>;

export function parseLinkRequest(
  input: Record<string, string>,
): { ok: true; value: LinkRequest } | { ok: false; errors: Partial<Record<string, string>> } {
  const result = linkSchema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const errors: Partial<Record<string, string>> = {};
  for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { ok: false, errors };
}
