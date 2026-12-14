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

/** The placeholder room types, used until staff add real ones. */
const placeholderRoomIds: readonly string[] = roomTypes.map((room) => room.id);

/** 10 to 15 digits, allowing spaces, dashes, brackets and a leading +. Fits Indian and overseas numbers. */
export function isPhone(value: string): boolean {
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

const schemaFor = (roomIds: readonly string[]) =>
  z.object({
    name: nameField,
    phone: phoneField,
    stayFor: z.enum(stayForOptions, "choose"),
    stayLength: z.enum(stayLengthOptions, "choose"),
    preferredDates: optionalText(200),
    roomType: z
      .string()
      .optional()
      .transform((value) => value || NOT_SURE)
      .refine((value) => value === NOT_SURE || roomIds.includes(value), "choose"),
    message: optionalText(1000),
    consent: z.literal(true, "consent"),
  });

export type Enquiry = z.output<ReturnType<typeof schemaFor>>;
export type EnquiryField = keyof Enquiry;

export type EnquiryResult =
  | { ok: true; enquiry: Enquiry }
  | { ok: false; errors: Partial<Record<EnquiryField, EnquiryErrorCode>> };

/**
 * Checks an enquiry against the room types visitors can choose from. On
 * failure, gives the first problem with each field.
 */
export function parseEnquiry(input: unknown, roomIds: readonly string[] = placeholderRoomIds): EnquiryResult {
  const result = schemaFor(roomIds).safeParse(input);
  if (result.success) return { ok: true, enquiry: result.data };

  const errors: Partial<Record<EnquiryField, EnquiryErrorCode>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as EnquiryField;
    errors[field] ??= issue.message as EnquiryErrorCode;
  }
  return { ok: false, errors };
}
