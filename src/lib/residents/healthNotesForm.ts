import { z } from "zod";
import { isPhone } from "@/lib/enquiry";

// Checking the health notes form. Every field may be left empty. Error codes
// are looked up in admin.errors; the database checks the same limits again.

export const healthFields = ["doctorName", "doctorPhone", "medicines", "allergies", "careNeeds"] as const;

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "tooLong")
    .transform((value) => (value === "" ? null : value));

const schema = z.object({
  doctorName: optional(100).refine((value) => value === null || value.length >= 2, "tooShort"),
  doctorPhone: z
    .string()
    .trim()
    .refine((value) => value === "" || isPhone(value), "phoneInvalid")
    .transform((value) => (value === "" ? null : value)),
  medicines: optional(2000),
  allergies: optional(1000),
  careNeeds: optional(2000),
});

export type HealthNotes = z.output<typeof schema>;

export function parseHealthNotes(
  input: Record<string, string>,
): { ok: true; value: HealthNotes } | { ok: false; errors: Partial<Record<string, string>> } {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const errors: Partial<Record<string, string>> = {};
  for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { ok: false, errors };
}
