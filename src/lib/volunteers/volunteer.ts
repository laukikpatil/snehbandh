import { z } from "zod";
import { nameField, phoneField } from "@/lib/enquiry";

// The rules for a volunteer sign-up, checked on the server before it is
// saved or emailed. Ways to help match the database's list.

export const helpOptions = ["teaching", "outings", "health", "driving", "events", "other"] as const;
export type HelpOption = (typeof helpOptions)[number];

const schema = z.object({
  name: nameField,
  phone: phoneField,
  email: z
    .string()
    .trim()
    .max(200, "tooLong")
    .refine((value) => value === "" || z.email().safeParse(value).success, "emailInvalid")
    .transform((value) => value || undefined),
  // The form sends the ticked boxes joined by commas.
  helpWith: z
    .string()
    .transform((value) => value.split(",").filter(Boolean))
    .pipe(z.array(z.enum(helpOptions, "chooseSome")).min(1, "chooseSome").max(helpOptions.length))
    .transform((values) => helpOptions.filter((o) => values.includes(o))),
  availability: z.string("required").trim().min(1, "required").min(2, "tooShort").max(300, "tooLong"),
  message: z
    .string()
    .trim()
    .max(1000, "tooLong")
    .optional()
    .transform((value) => value || undefined),
  consent: z.literal(true, "consentVolunteer"),
});

export type Volunteer = z.output<typeof schema>;

export type VolunteerResult =
  | { ok: true; volunteer: Volunteer }
  | { ok: false; errors: Partial<Record<keyof Volunteer, string>> };

/** Checks a volunteer sign-up. On failure, gives the first problem with each field. */
export function parseVolunteer(input: unknown): VolunteerResult {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, volunteer: result.data };
  const errors: Partial<Record<keyof Volunteer, string>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof Volunteer;
    errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}
