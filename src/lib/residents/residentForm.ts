import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { isPhone, nameField, phoneField } from "@/lib/enquiry";

// Checking the resident forms. Error codes are looked up in admin.errors.
// The database checks the same rules again.

export const idTypes = ["aadhaar", "pan", "passport", "voter_id", "driving_licence", "other"] as const;
export type IdType = (typeof idTypes)[number];

export const residentFields = ["fullName", "phone", "idType", "idLast4"] as const;
export const newResidentFields = [...residentFields, "consent", "consentDate"] as const;
export const contactFields = ["name", "relationship", "phone"] as const;

const optionalPhone = z
  .string()
  .trim()
  .refine((value) => value === "" || isPhone(value), "phoneInvalid")
  .transform((value) => (value === "" ? null : value));

const detailsSchema = z
  .object({
    fullName: nameField,
    phone: optionalPhone,
    idType: z
      .string()
      .trim()
      .refine((value) => value === "" || (idTypes as readonly string[]).includes(value), "choose")
      .transform((value) => (value === "" ? null : (value as IdType))),
    idLast4: z
      .string()
      .trim()
      .transform((value) => value.replace(/\s/g, "").toUpperCase())
      .refine((value) => value === "" || /^[A-Z0-9]{4}$/.test(value), "idLast4Invalid")
      .transform((value) => (value === "" ? null : value)),
  })
  .superRefine((value, ctx) => {
    if (value.idType !== null && value.idLast4 === null) {
      ctx.addIssue({ code: "custom", path: ["idLast4"], message: "idLast4Needed" });
    }
    if (value.idType === null && value.idLast4 !== null) {
      ctx.addIssue({ code: "custom", path: ["idType"], message: "idTypeNeeded" });
    }
  });

export type ResidentDetails = z.output<typeof detailsSchema>;
export type NewResident = ResidentDetails & { consentDate: string };

const contactSchema = z.object({
  name: nameField,
  relationship: z.string("required").trim().min(1, "required").min(2, "tooShort").max(60, "tooLong"),
  phone: phoneField,
});

export type Contact = z.output<typeof contactSchema>;

type Errors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Errors };

function firstErrors(issues: { path: PropertyKey[]; message: string }[]): Errors {
  const errors: Errors = {};
  for (const issue of issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

export function parseResidentDetails(input: Record<string, string>): Parsed<ResidentDetails> {
  const result = detailsSchema.safeParse(input);
  return result.success ? { ok: true, value: result.data } : { ok: false, errors: firstErrors(result.error.issues) };
}

/** A new resident also needs their consent, given today or earlier (`today` in India). */
export function parseNewResident(input: Record<string, string>, today: string): Parsed<NewResident> {
  const details = parseResidentDetails(input);
  const errors: Errors = details.ok ? {} : { ...details.errors };
  if (input.consent !== "yes") errors.consent = "consentNeeded";
  const date = (input.consentDate ?? "").trim();
  if (!isIsoDate(date)) errors.consentDate = "dateInvalid";
  else if (date > today) errors.consentDate = "consentInFuture";
  if (!details.ok || Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { ...details.value, consentDate: date } };
}

export function parseContact(input: Record<string, string>): Parsed<Contact> {
  const result = contactSchema.safeParse(input);
  return result.success ? { ok: true, value: result.data } : { ok: false, errors: firstErrors(result.error.issues) };
}
