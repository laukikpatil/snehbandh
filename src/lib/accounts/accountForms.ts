import { z } from "zod";
import { isIsoDate } from "@/lib/dates";

// Checking the accounts forms: money in, moving money between accounts,
// cancelling an entry, and the settings (accounts, categories, limits).
// Error codes are looked up in admin.errors. The database checks the same
// rules again.

export const incomeMethods = ["cash", "upi", "bank", "cheque", "card", "online"] as const;
export type IncomeMethod = (typeof incomeMethods)[number];

type Errors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Errors };

export function parse<T>(schema: z.ZodType<T>, input: Record<string, string>): Parsed<T> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const errors: Errors = {};
  for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { ok: false, errors };
}

export const optionalText = (max: number, min = 1) =>
  z
    .string()
    .trim()
    .max(max, "tooLong")
    .refine((v) => v === "" || v.length >= min, "tooShort")
    .transform((v) => (v === "" ? null : v));

export const requiredText = (max: number) => z.string().trim().min(1, "required").min(2, "tooShort").max(max, "tooLong");

/** Whole rupees, written with or without commas and ₹, from `min` up to 10 crore. */
export const rupees = (min: number, code: string) =>
  z
    .string()
    .trim()
    .min(1, "required")
    .transform((v) => v.replace(/[₹,\s]/g, ""))
    .refine((v) => /^-?\d{1,9}$/.test(v) && Number(v) >= min && Number(v) <= 100_000_000, code)
    .transform(Number);

export const pastDate = (today: string) =>
  z
    .string()
    .trim()
    .min(1, "required")
    .refine(isIsoDate, "dateInvalid")
    .refine((v) => v <= today, "dateInFuture");

export const choice = z.string().trim().min(1, "choose");

const incomeSchema = (today: string) =>
  z.object({
    date: pastDate(today),
    account: choice,
    category: choice,
    amount: rupees(1, "moneyInvalid"),
    method: z.enum(incomeMethods, "choose"),
    party: optionalText(100, 2),
    description: requiredText(300),
    reference: optionalText(60),
  });
export type Income = z.output<ReturnType<typeof incomeSchema>>;

/** `today` is the date in India (YYYY-MM-DD). */
export function parseIncome(input: Record<string, string>, today: string): Parsed<Income> {
  return parse(incomeSchema(today), input);
}

const transferSchema = (today: string) =>
  z
    .object({
      date: pastDate(today),
      from: choice,
      to: choice,
      amount: rupees(1, "moneyInvalid"),
      description: requiredText(300),
      reference: optionalText(60),
    })
    .refine((t) => t.from !== t.to, { path: ["to"], message: "sameAccount" });
export type Transfer = z.output<ReturnType<typeof transferSchema>>;

export function parseTransfer(input: Record<string, string>, today: string): Parsed<Transfer> {
  return parse(transferSchema(today), input);
}

const reasonSchema = z.object({
  reason: z.string().trim().min(1, "required").min(3, "reasonTooShort").max(300, "tooLong"),
});

export function parseReason(input: Record<string, string>): Parsed<string> {
  const parsed = parse(reasonSchema, input);
  return parsed.ok ? { ok: true, value: parsed.value.reason } : parsed;
}

export const accountKinds = ["cash", "bank"] as const;

const moneyAccountSchema = z
  .object({
    name: requiredText(60),
    kind: z.enum(accountKinds, "choose"),
    lastDigits: z
      .string()
      .trim()
      .refine((v) => v === "" || /^\d{4}$/.test(v), "lastDigitsInvalid")
      .transform((v) => (v === "" ? null : v)),
    openingBalance: z
      .string()
      .trim()
      .transform((v) => v.replace(/[₹,\s]/g, "") || "0")
      .refine((v) => /^-?\d{1,9}$/.test(v) && Math.abs(Number(v)) <= 100_000_000, "openingInvalid")
      .transform(Number),
    openingDate: z.string().trim().min(1, "required").refine(isIsoDate, "dateInvalid"),
  })
  // Only bank accounts have account numbers.
  .transform((a) => ({ ...a, lastDigits: a.kind === "bank" ? a.lastDigits : null }));
export type MoneyAccountInput = z.output<typeof moneyAccountSchema>;

export function parseMoneyAccount(input: Record<string, string>): Parsed<MoneyAccountInput> {
  return parse(moneyAccountSchema, input);
}

export const directions = ["in", "out"] as const;

const categorySchema = z.object({
  name: requiredText(60),
  direction: z.enum(directions, "choose"),
});
export type CategoryInput = z.output<typeof categorySchema>;

export function parseCategory(input: Record<string, string>): Parsed<CategoryInput> {
  return parse(categorySchema, input);
}

const settingsSchema = z.object({
  approvalLimit: z
    .string()
    .trim()
    .min(1, "required")
    .transform((v) => v.replace(/[₹,\s]/g, ""))
    .refine((v) => /^\d{1,8}$/.test(v) && Number(v) <= 10_000_000, "limitInvalid")
    .transform(Number),
  stayCashAccount: choice,
  stayBankAccount: choice,
});
export type SettingsInput = z.output<typeof settingsSchema>;

export function parseSettings(input: Record<string, string>): Parsed<SettingsInput> {
  return parse(settingsSchema, input);
}
