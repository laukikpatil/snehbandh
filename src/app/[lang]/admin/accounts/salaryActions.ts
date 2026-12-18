"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { parseReason } from "@/lib/accounts/accountForms";
import type { AccountsResult } from "@/lib/accounts/accountsData";
import { advanceLeft, parseAdvance, parseEmployee, parseSalary, salaryAmounts } from "@/lib/accounts/salaryForms";
import {
  cancelStaffPayment,
  decideStaffPayment,
  getEmployee,
  recordAdvance,
  recordSalary,
  saveEmployee,
  setEmployeeActive,
} from "@/lib/accounts/salariesData";
import { todayInIndia } from "@/lib/dates";
import { readForm } from "@/lib/forms/runForm";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, canSeeAccounts } from "@/lib/staff/roles";
import type { AccountsFormState } from "./actions";
import type { ApproveState } from "./billActions";

// The salaries forms and buttons. The database checks who may do what again:
// only super admins add employees or change pay.

type Who = "accounts" | "superAdmin";

async function allowed(lang: string, who: Who): Promise<boolean> {
  const me = await requireStaff(lang);
  return who === "superAdmin" ? canManageStaff(me.role) : canSeeAccounts(me);
}

const problem = (values: Record<string, string>, attempt: number, result: AccountsResult): AccountsFormState => ({
  status: "problem",
  errors: {},
  values,
  attempt,
  result: result === "saved" ? "failed" : result,
});

const employeeFields = ["name", "jobTitle", "joinedOn", "monthlySalary"];

/** Adds an employee (no `id`, then opens their page) or changes one. Super admins only. */
export async function saveEmployeeForm(
  lang: string,
  id: string | null,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const ticked = formData.getAll("deductions").map(String);
  const values = { ...readForm(formData, employeeFields), deductions: ticked.join(",") };
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "superAdmin"))) return problem(values, attempt, "notAllowed");
  const tick = (name: string) => (ticked.includes(name) ? "yes" : "");
  const parsed = parseEmployee({ ...values, pf: tick("pf"), esi: tick("esi"), professionalTax: tick("professionalTax") });
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const saved = await saveEmployee(parsed.value, id ?? undefined);
  if (saved.result !== "saved" || !saved.id) return problem(values, attempt, saved.result);
  if (!id) redirect(`/${lang}/admin/accounts/salaries/employees/${saved.id}`);
  refresh();
  return { status: "saved", errors: {}, values, attempt };
}

export async function toggleEmployee(lang: string, id: string, active: boolean, previous: ApproveState): Promise<ApproveState> {
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "superAdmin"))) return { attempt, result: "notAllowed" };
  const result = await setEmployeeActive(id, active);
  if (result !== "saved") return { attempt, result };
  refresh();
  return { attempt };
}

export async function saveSalary(
  lang: string,
  employeeId: string,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const values = readForm(formData, ["month", ...salaryAmounts, "note", "paidOn", "account", "method", "reference"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "accounts"))) return problem(values, attempt, "notAllowed");
  const employee = await getEmployee(employeeId);
  if (!employee || !employee.active) return problem(values, attempt, "employee");
  const left = advanceLeft(employee.staff_advances, employee.salaries);
  const parsed = parseSalary(values, todayInIndia(new Date()), employee.monthly_salary, left);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const saved = await recordSalary(employeeId, parsed.value);
  if (saved.result !== "saved" || !saved.id) return problem(values, attempt, saved.result);
  redirect(`/${lang}/admin/accounts/salaries/payslip/${saved.id}${saved.waiting ? "?waiting=1" : ""}`);
}

export async function saveAdvance(
  lang: string,
  employeeId: string,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const values = readForm(formData, ["givenOn", "account", "amount", "method", "note"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "accounts"))) return problem(values, attempt, "notAllowed");
  const parsed = parseAdvance(values, todayInIndia(new Date()));
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const saved = await recordAdvance(employeeId, parsed.value);
  if (saved.result !== "saved") return problem(values, attempt, saved.result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}

type Table = "salaries" | "staff_advances";

export async function approveStaffPayment(lang: string, table: Table, id: string, previous: ApproveState): Promise<ApproveState> {
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "superAdmin"))) return { attempt, result: "notAllowed" };
  const result = await decideStaffPayment(table, id, true, null);
  if (result !== "saved") return { attempt, result };
  refresh();
  return { attempt };
}

async function withReason(
  lang: string,
  who: Who,
  change: (reason: string) => Promise<AccountsResult>,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const values = readForm(formData, ["reason"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, who))) return problem(values, attempt, "notAllowed");
  const parsed = parseReason(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await change(parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}

export async function rejectStaffPayment(lang: string, table: Table, id: string, previous: AccountsFormState, formData: FormData) {
  return withReason(lang, "superAdmin", (reason) => decideStaffPayment(table, id, false, reason), previous, formData);
}

export async function cancelStaffPaymentForm(lang: string, table: Table, id: string, previous: AccountsFormState, formData: FormData) {
  return withReason(lang, "accounts", (reason) => cancelStaffPayment(table, id, reason), previous, formData);
}
