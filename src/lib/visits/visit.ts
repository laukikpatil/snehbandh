import { z } from "zod";
import { nameField, phoneField } from "@/lib/enquiry";

// The rules for a request to visit. Dates are counted in Indian time, so
// "today" means today in Kagal wherever the server runs.

export const timeOfDayOptions = ["morning", "afternoon", "evening"] as const;
export const MAX_VISITORS = 10;
const MAX_DAYS_AHEAD = 365;

/** Today's date in India as YYYY-MM-DD. */
export function todayInIndia(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** True for a real calendar date written as YYYY-MM-DD (rejects 31 February). */
function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function schemaFor(today: string) {
  const latest = addDays(today, MAX_DAYS_AHEAD);
  return z.object({
    name: nameField,
    phone: phoneField,
    visitDate: z
      .string("dateInvalid")
      .trim()
      .refine(isCalendarDate, { message: "dateInvalid", abort: true })
      .refine((date) => date >= today, { message: "datePast", abort: true })
      .refine((date) => date <= latest, "dateTooFar"),
    timeOfDay: z.enum(timeOfDayOptions, "choose"),
    visitors: z
      .string("visitorsInvalid")
      .trim()
      .regex(/^\d{1,2}$/, "visitorsInvalid")
      .transform(Number)
      .refine((count) => count >= 1 && count <= MAX_VISITORS, "visitorsInvalid"),
    consent: z.literal(true, "consent"),
  });
}

export type Visit = z.output<ReturnType<typeof schemaFor>>;

export type VisitResult =
  | { ok: true; visit: Visit }
  | { ok: false; errors: Partial<Record<keyof Visit, string>> };

/** Checks a visit request. On failure, gives the first problem with each field. */
export function parseVisit(input: unknown, now: Date): VisitResult {
  const result = schemaFor(todayInIndia(now)).safeParse(input);
  if (result.success) return { ok: true, visit: result.data };
  const errors: Partial<Record<keyof Visit, string>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof Visit;
    errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}
