import { z } from "zod";
import { roomTypes } from "@/content/rooms";

// The rules for a stay enquiry. The website checks every enquiry against
// these on the server before saving or emailing it, even if the visitor's
// browser has already checked it.

export const stayForOptions = ["self", "relative", "other"] as const;
export const stayLengthOptions = ["short", "long"] as const;
export const NOT_SURE = "notSure";

/** Codes for what is wrong with a field; the form shows matching text from the dictionary. */
export type EnquiryErrorCode =
  | "required"
  | "tooShort"
  | "tooLong"
  | "phoneInvalid"
  | "choose"
  | "consent";

const roomChoices: readonly string[] = [...roomTypes.map((room) => room.id), NOT_SURE];

/** 10 to 15 digits, allowing spaces, dashes, brackets and a leading +. Fits Indian and overseas numbers. */
function isPhone(value: string): boolean {
  if (!/^\+?[\d\s\-()]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, "").length;
  return digits >= 10 && digits <= 15;
}

/** Optional free text: blank becomes "not given". */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "tooLong")
    .optional()
    .transform((value) => value || undefined);

/** Name and phone rules, shared with the visit form. */
export const nameField = z
  .string("required")
  .trim()
  .min(1, "required")
  .min(2, "tooShort")
  .max(100, "tooLong");
export const phoneField = z.string("required").trim().min(1, "required").refine(isPhone, "phoneInvalid");

const schema = z.object({
  name: nameField,
  phone: phoneField,
  stayFor: z.enum(stayForOptions, "choose"),
  stayLength: z.enum(stayLengthOptions, "choose"),
  preferredDates: optionalText(200),
  roomType: z
    .string()
    .optional()
    .transform((value) => value || NOT_SURE)
    .refine((value) => roomChoices.includes(value), "choose"),
  message: optionalText(1000),
  consent: z.literal(true, "consent"),
});

export type Enquiry = z.output<typeof schema>;
export type EnquiryField = keyof Enquiry;

export type EnquiryResult =
  | { ok: true; enquiry: Enquiry }
  | { ok: false; errors: Partial<Record<EnquiryField, EnquiryErrorCode>> };

/** Checks an enquiry. On failure, gives the first problem with each field. */
export function parseEnquiry(input: unknown): EnquiryResult {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, enquiry: result.data };

  const errors: Partial<Record<EnquiryField, EnquiryErrorCode>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as EnquiryField;
    errors[field] ??= issue.message as EnquiryErrorCode;
  }
  return { ok: false, errors };
}
