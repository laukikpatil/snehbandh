import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { choice, optionalText, parse, pastDate, requiredText, rupees, type Parsed } from "./accountForms";

// Checking the salaries forms: an employee (super admins), a month's salary
// and an advance (accounts staff). Error codes are looked up in admin.errors.
// The database checks the same rules again; it takes the base pay from the
// employee, never from the form.

export const salaryMethods = ["bank", "upi", "cash", "cheque"] as const;
export type SalaryMethod = (typeof salaryMethods)[number];

/** Amounts taken off or added to a salary, in the order they are shown. */
export const salaryAmounts = [
  "overtime",
  "leaveDeduction",
  "pf",
  "esi",
  "professionalTax",
  "tds",
  "advanceRecovery",
  "otherDeduction",
] as const;
export type SalaryAmount = (typeof salaryAmounts)[number];

const tick = z
  .string()
  .optional()
  .transform((v) => v === "yes");

const employeeSchema = z.object({
  name: requiredText(100),
  jobTitle: requiredText(60),
  joinedOn: z.string().trim().min(1, "required").refine(isIsoDate, "dateInvalid"),
  monthlySalary: rupees(1, "moneyInvalid").refine((v) => v <= 10_000_000, "moneyInvalid"),
  pf: tick,
  esi: tick,
  professionalTax: tick,
});
export type EmployeeInput = z.output<typeof employeeSchema>;

export function parseEmployee(input: Record<string, string>): Parsed<EmployeeInput> {
  return parse(employeeSchema, { name: "", jobTitle: "", joinedOn: "", monthlySalary: "", ...input });
}

/** Blank means nothing: whole rupees, 0 or more. */
const amountOrZero = z
  .string()
  .optional()
  .transform((v) => (v ?? "").trim().replace(/[₹,\s]/g, ""))
  .refine((v) => v === "" || (/^\d{1,8}$/.test(v) && Number(v) <= 10_000_000), "moneyInvalid")
  .transform((v) => (v === "" ? 0 : Number(v)));

/** "2026-12": a real month, not after the current one. */
const monthField = (today: string) =>
  z
    .string()
    .trim()
    .refine((v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v <= today.slice(0, 7), "monthInvalid");

/** Pay after overtime, leave and deductions. */
export function salaryNet(base: number, a: Record<SalaryAmount, number>): number {
  return (
    base +
    a.overtime -
    a.leaveDeduction -
    a.pf -
    a.esi -
    a.professionalTax -
    a.tds -
    a.advanceRecovery -
    a.otherDeduction
  );
}

const salarySchema = (today: string, base: number, advanceLeft: number) =>
  z
    .object({
      month: monthField(today),
      ...Object.fromEntries(salaryAmounts.map((k) => [k, amountOrZero])),
      note: optionalText(300, 2),
      paidOn: pastDate(today),
      account: choice,
      method: z.enum(salaryMethods, "choose"),
      reference: optionalText(60),
    })
    .transform((v) => v as typeof v & Record<SalaryAmount, number>)
    .refine((v) => v.leaveDeduction <= base, { path: ["leaveDeduction"], message: "leaveTooMuch" })
    .refine((v) => v.advanceRecovery <= advanceLeft, { path: ["advanceRecovery"], message: "recoveryTooMuch" })
    .refine((v) => salaryNet(base, v) >= 0, { path: ["otherDeduction"], message: "deductionsTooMuch" });
export type SalaryInput = z.output<ReturnType<typeof salarySchema>>;

/**
 * A month's salary for an employee paid `base` a month, with `advanceLeft`
 * still to recover. `today` is the date in India (YYYY-MM-DD).
 */
export function parseSalary(
  input: Record<string, string>,
  today: string,
  base: number,
  advanceLeft: number,
): Parsed<SalaryInput> {
  const blank = { month: "", note: "", paidOn: "", account: "", method: "", reference: "" };
  return parse(salarySchema(today, base, advanceLeft), { ...blank, ...input });
}

const advanceSchema = (today: string) =>
  z.object({
    givenOn: pastDate(today),
    account: choice,
    amount: rupees(1, "moneyInvalid").refine((v) => v <= 10_000_000, "moneyInvalid"),
    method: z.enum(salaryMethods, "choose"),
    note: requiredText(300),
  });
export type AdvanceInput = z.output<ReturnType<typeof advanceSchema>>;

export function parseAdvance(input: Record<string, string>, today: string): Parsed<AdvanceInput> {
  return parse(advanceSchema(today), { givenOn: "", account: "", amount: "", method: "", note: "", ...input });
}

/** Advance given (paid) less what salaries (paid or waiting) have recovered. */
export function advanceLeft(
  advances: { amount: number; status: string }[],
  salaries: { advance_recovery: number; status: string }[],
): number {
  const given = advances.filter((a) => a.status === "paid").reduce((s, a) => s + a.amount, 0);
  const recovered = salaries
    .filter((s) => s.status === "paid" || s.status === "waiting_approval")
    .reduce((s, x) => s + x.advance_recovery, 0);
  return given - recovered;
}
