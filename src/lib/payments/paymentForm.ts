import { z } from "zod";
import { nameField } from "@/lib/enquiry";

// Checking the payment form and the cancel-a-receipt form. Error codes are
// looked up in admin.errors. The database checks the same rules again.

export const paymentMethods = ["upi", "bank", "cash"] as const;
export type PaymentMethod = (typeof paymentMethods)[number];

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (value: string) => isoDate.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "tooLong")
    .transform((value) => (value === "" ? null : value));

const paymentSchema = (today: string) =>
  z.object({
    amount: z
      .string()
      .trim()
      .min(1, "required")
      .transform((value) => value.replace(/[₹,\s]/g, ""))
      .refine((value) => /^\d{1,7}$/.test(value) && Number(value) >= 1 && Number(value) <= 1_000_000, "amountInvalid")
      .transform(Number),
    method: z.enum(paymentMethods, "choose"),
    reference: optionalText(60),
    paidOn: z
      .string()
      .trim()
      .min(1, "required")
      .refine(validDate, "dateInvalid")
      .refine((value) => value <= today, "paidInFuture"),
    payerName: nameField,
    covers: optionalText(100),
  });

export type Payment = z.output<ReturnType<typeof paymentSchema>>;

type Errors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Errors };

function firstErrors(issues: { path: PropertyKey[]; message: string }[]): Errors {
  const errors: Errors = {};
  for (const issue of issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

/** `today` is the date in India (YYYY-MM-DD); a payment cannot be dated later. */
export function parsePayment(input: Record<string, string>, today: string): Parsed<Payment> {
  const result = paymentSchema(today).safeParse(input);
  return result.success ? { ok: true, value: result.data } : { ok: false, errors: firstErrors(result.error.issues) };
}

const cancelSchema = z.object({
  reason: z.string().trim().min(1, "required").min(3, "reasonTooShort").max(300, "tooLong"),
});

export function parseCancelReason(input: Record<string, string>): Parsed<string> {
  const result = cancelSchema.safeParse(input);
  return result.success ? { ok: true, value: result.data.reason } : { ok: false, errors: firstErrors(result.error.issues) };
}
