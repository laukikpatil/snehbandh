import { z } from "zod";
import { staffRoles } from "./roles";

// Adding a staff member. Error messages are codes looked up in admin.errors.

const newStaffSchema = z.object({
  name: z.string().trim().min(1, "required").min(2, "nameTooShort").max(100, "tooLong"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "required")
    .max(254, "tooLong")
    .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "emailInvalid"),
  role: z.enum(staffRoles, { error: "required" }),
});

export type NewStaff = z.infer<typeof newStaffSchema>;

export type ParsedStaff =
  | { ok: true; staff: NewStaff }
  | { ok: false; errors: Partial<Record<keyof NewStaff, string>> };

export function parseNewStaff(input: Record<string, string>): ParsedStaff {
  const result = newStaffSchema.safeParse(input);
  if (result.success) return { ok: true, staff: result.data };
  const errors: Partial<Record<keyof NewStaff, string>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof NewStaff;
    errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}
