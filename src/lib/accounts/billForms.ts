import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { choice, optionalText, parse, pastDate, requiredText, rupees, type Parsed } from "./accountForms";

// Checking the bills forms: a bill or expense (paid now or later), a payment
// against a bill, and a bill photo sent to the accounts inbox. Error codes are
// looked up in admin.errors. The database checks the same rules again.

export const billMethods = ["cash", "upi", "bank", "cheque", "card"] as const;
export type BillMethod = (typeof billMethods)[number];

/** A GSTIN: 2 digits, a PAN, an entity number, "Z" and a check character. */
const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || isIsoDate(v), "dateInvalid")
  .transform((v) => (v === "" ? null : v));

const optionalRupees = z
  .string()
  .trim()
  .transform((v) => v.replace(/[₹,\s]/g, ""))
  .refine((v) => v === "" || (/^\d{1,9}$/.test(v) && Number(v) <= 100_000_000), "gstInvalid")
  .transform((v) => (v === "" ? null : Number(v)));

const paymentFields = (today: string) => ({
  paidOn: pastDate(today),
  account: choice,
  method: z.enum(billMethods, "choose"),
  reference: optionalText(60),
});

const billSchema = (today: string) =>
  z
    .object({
      vendor: requiredText(100),
      billNumber: optionalText(40),
      billDate: pastDate(today),
      dueDate: optionalDate,
      category: choice,
      description: requiredText(300),
      amount: rupees(1, "moneyInvalid"),
      gstAmount: optionalRupees,
      gstin: z
        .string()
        .trim()
        .toUpperCase()
        .refine((v) => v === "" || gstinPattern.test(v), "gstinInvalid")
        .transform((v) => (v === "" ? null : v)),
      paidNow: z.enum(["yes", "no"], "choose"),
      sameAnyway: z.string().transform((v) => v === "yes"),
    })
    .refine((b) => !b.dueDate || b.dueDate >= b.billDate, { path: ["dueDate"], message: "dueBeforeBill" })
    .refine((b) => b.gstAmount === null || b.gstAmount <= b.amount, { path: ["gstAmount"], message: "gstTooBig" });

export type BillInput = z.output<ReturnType<typeof billSchema>> & {
  payment: { paidOn: string; account: string; method: BillMethod; reference: string | null } | null;
};

/**
 * A bill, and when "paid now" its payment of the full amount. `today` is the
 * date in India (YYYY-MM-DD).
 */
export function parseBill(input: Record<string, string>, today: string): Parsed<BillInput> {
  const bill = parse(billSchema(today), { sameAnyway: "", ...input });
  const paid = input.paidNow === "yes" ? parse(z.object(paymentFields(today)), { paidOn: "", account: "", method: "", reference: "", ...input }) : null;
  if (!bill.ok || (paid && !paid.ok)) {
    return { ok: false, errors: { ...(bill.ok ? {} : bill.errors), ...(paid && !paid.ok ? paid.errors : {}) } };
  }
  return { ok: true, value: { ...bill.value, payment: paid && paid.ok ? paid.value : null } };
}

const billPaymentSchema = (today: string, leftToPay: number) =>
  z.object({ ...paymentFields(today), amount: rupees(1, "moneyInvalid") }).refine((p) => p.amount <= leftToPay, {
    path: ["amount"],
    message: "moreThanLeft",
  });
export type BillPaymentInput = z.output<ReturnType<typeof billPaymentSchema>>;

/** A payment against a bill, at most what is left to pay. */
export function parseBillPayment(input: Record<string, string>, today: string, leftToPay: number): Parsed<BillPaymentInput> {
  return parse(billPaymentSchema(today, leftToPay), input);
}

const submissionSchema = z.object({
  note: requiredText(300),
  amount: z
    .string()
    .trim()
    .transform((v) => v.replace(/[₹,\s]/g, ""))
    .refine((v) => v === "" || (/^\d{1,9}$/.test(v) && Number(v) >= 1 && Number(v) <= 100_000_000), "moneyInvalid")
    .transform((v) => (v === "" ? null : Number(v))),
});
export type SubmissionInput = z.output<typeof submissionSchema>;

/** The note (and amount, if known) sent with a bill photo. */
export function parseSubmission(input: Record<string, string>): Parsed<SubmissionInput> {
  return parse(submissionSchema, input);
}

/** Money paid so far on a bill and what is left, counting payments waiting for approval. */
export function billProgress(amount: number, payments: { amount: number; status: string }[]) {
  const counted = payments.filter((p) => p.status === "paid" || p.status === "waiting_approval");
  const paid = payments.filter((p) => p.status === "paid").reduce((sum, p) => sum + p.amount, 0);
  const waiting = counted.reduce((sum, p) => sum + p.amount, 0) - paid;
  const left = amount - paid - waiting;
  const state = left === 0 && waiting === 0 ? "paid" : paid > 0 || waiting > 0 ? "partPaid" : "unpaid";
  return { paid, waiting, left, state } as const;
}

/** Same vendor (ignoring case and spaces), bill number and amount: probably recorded already. */
export function looksLikeSameBill(
  a: { vendor: string; billNumber: string | null; amount: number },
  b: { vendor: string; bill_number: string | null; amount: number },
): boolean {
  const name = (v: string) => v.toLowerCase().replace(/\s+/g, " ").trim();
  return (
    a.billNumber !== null &&
    b.bill_number !== null &&
    name(a.vendor) === name(b.vendor) &&
    a.billNumber.trim().toLowerCase() === b.bill_number.trim().toLowerCase() &&
    a.amount === b.amount
  );
}
