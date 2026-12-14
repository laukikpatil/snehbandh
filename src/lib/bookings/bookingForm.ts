import { z } from "zod";
import { nameField, phoneField } from "@/lib/enquiry";

// Checking the booking form. Error codes are looked up in admin.errors.
// The database checks the same rules again and refuses double bookings.

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (value: string) => isoDate.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

const datesSchema = z
  .object({
    stayLength: z.enum(["short", "long"], "choose"),
    arrival: z.string().trim().min(1, "required").refine(validDate, "dateInvalid"),
    departure: z
      .string()
      .trim()
      .refine((value) => value === "" || validDate(value), "dateInvalid")
      .transform((value) => (value === "" ? null : value)),
  })
  .superRefine((value, ctx) => {
    if (value.stayLength === "short" && value.departure === null) {
      ctx.addIssue({ code: "custom", path: ["departure"], message: "departureNeeded" });
    }
    if (value.departure !== null && value.departure <= value.arrival) {
      ctx.addIssue({ code: "custom", path: ["departure"], message: "departureAfterArrival" });
    }
  });

export type StayDates = z.output<typeof datesSchema>;

const guestSchema = z.object({
  guestName: nameField,
  guestPhone: phoneField,
  bedId: z.uuid("chooseBed"),
});

export type Guest = z.output<typeof guestSchema>;

type Errors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Errors };

function firstErrors(issues: { path: PropertyKey[]; message: string }[]): Errors {
  const errors: Errors = {};
  for (const issue of issues) {
    const field = String(issue.path[0]);
    errors[field] ??= issue.message;
  }
  return errors;
}

export function parseStayDates(input: Record<string, string>): Parsed<StayDates> {
  const result = datesSchema.safeParse(input);
  return result.success ? { ok: true, value: result.data } : { ok: false, errors: firstErrors(result.error.issues) };
}

export function parseGuest(input: Record<string, string>): Parsed<Guest> {
  const result = guestSchema.safeParse(input);
  return result.success ? { ok: true, value: result.data } : { ok: false, errors: firstErrors(result.error.issues) };
}

/** Nights between arrival and departure, or null for an open long stay. */
export function nights(dates: { arrival: string; departure: string | null }): number | null {
  if (dates.departure === null) return null;
  return Math.round((Date.parse(dates.departure) - Date.parse(dates.arrival)) / 86_400_000);
}
