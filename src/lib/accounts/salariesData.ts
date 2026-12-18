import "server-only";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import { createStaffClient } from "@/lib/supabase/server";
import { accountsResult, isId, type AccountsResult } from "./accountsData";
import type { AdvanceInput, EmployeeInput, SalaryInput } from "./salaryForms";

// Reading and recording employees, salaries and advances as the signed-in
// staff member. The database lets accounts staff read and record, and only
// super admins add employees or change pay
// (supabase/migrations/*_accounts_salaries.sql). Salary details are personal:
// never put them in addresses or logs.

const facility = organisation.facilityId;
const method = z.enum(["bank", "upi", "cash", "cheque"]);
const status = z.enum(["waiting_approval", "paid", "rejected", "cancelled"]);

const salarySchema = z.object({
  id: z.string(),
  employee_id: z.string(),
  month: z.string(),
  base: z.number(),
  overtime: z.number(),
  leave_deduction: z.number(),
  pf: z.number(),
  esi: z.number(),
  professional_tax: z.number(),
  tds: z.number(),
  advance_recovery: z.number(),
  other_deduction: z.number(),
  net: z.number(),
  note: z.string().nullable(),
  paid_on: z.string(),
  account_id: z.string(),
  method,
  reference: z.string().nullable(),
  status,
  reason: z.string().nullable(),
  decided_by: z.string().nullable(),
  created_by: z.string(),
  created_at: z.string(),
});
export type Salary = z.infer<typeof salarySchema>;
const salaryColumns =
  "id, employee_id, month, base, overtime, leave_deduction, pf, esi, professional_tax, tds, advance_recovery, other_deduction, net, note, paid_on, account_id, method, reference, status, reason, decided_by, created_by, created_at";

const advanceSchema = z.object({
  id: z.string(),
  employee_id: z.string(),
  given_on: z.string(),
  account_id: z.string(),
  amount: z.number(),
  method,
  note: z.string(),
  status,
  reason: z.string().nullable(),
  decided_by: z.string().nullable(),
  created_by: z.string(),
  created_at: z.string(),
});
export type Advance = z.infer<typeof advanceSchema>;
const advanceColumns = "id, employee_id, given_on, account_id, amount, method, note, status, reason, decided_by, created_by, created_at";

const employeeSchema = z.object({
  id: z.string(),
  name: z.string(),
  job_title: z.string(),
  joined_on: z.string(),
  monthly_salary: z.number(),
  pf: z.boolean(),
  esi: z.boolean(),
  professional_tax: z.boolean(),
  active: z.boolean(),
});
export type Employee = z.infer<typeof employeeSchema>;
const employeeColumns = "id, name, job_title, joined_on, monthly_salary, pf, esi, professional_tax, active";

const fullEmployeeSchema = employeeSchema.extend({
  salaries: z.array(salarySchema),
  staff_advances: z.array(advanceSchema),
});
export type EmployeeWithHistory = z.infer<typeof fullEmployeeSchema>;

export async function listEmployees(): Promise<Employee[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("employees").select(employeeColumns).eq("facility_id", facility).order("name");
  if (error) throw new Error(`Could not read employees (${error.code})`);
  return z.array(employeeSchema).parse(data);
}

/** An employee with every salary and advance, for their page and the salary form. */
export async function getEmployee(id: string): Promise<EmployeeWithHistory | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("employees")
    .select(`${employeeColumns}, salaries(${salaryColumns}), staff_advances(${advanceColumns})`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not read the employee (${error.code})`);
  return data ? fullEmployeeSchema.parse(data) : null;
}

const employeeRow = (input: EmployeeInput) => ({
  name: input.name,
  job_title: input.jobTitle,
  joined_on: input.joinedOn,
  monthly_salary: input.monthlySalary,
  pf: input.pf,
  esi: input.esi,
  professional_tax: input.professionalTax,
});

/** Adds an employee (no `id`) or changes one; super admins only. */
export async function saveEmployee(input: EmployeeInput, id?: string): Promise<{ result: AccountsResult; id?: string }> {
  const supabase = await createStaffClient();
  if (id) {
    if (!isId(id)) return { result: "notAllowed" };
    const { data, error } = await supabase.from("employees").update(employeeRow(input)).eq("id", id).select("id");
    if (!error && (data ?? []).length === 0) return { result: "notAllowed" };
    return { result: accountsResult(error), id };
  }
  const { data, error } = await supabase
    .from("employees")
    .insert({ facility_id: facility, ...employeeRow(input) })
    .select("id")
    .single();
  const result = accountsResult(error);
  return result === "saved" && data ? { result, id: String(data.id) } : { result: result === "saved" ? "failed" : result };
}

export async function setEmployeeActive(id: string, active: boolean): Promise<AccountsResult> {
  return update("employees", id, { active });
}

const salaryWithName = salarySchema.extend({ employees: z.object({ name: z.string(), job_title: z.string() }) });
export type SalaryWithName = z.infer<typeof salaryWithName>;

/** Salaries for a month ("2026-12-01"), every status. */
export async function listSalaries(month: string): Promise<SalaryWithName[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("salaries")
    .select(`${salaryColumns}, employees(name, job_title)`)
    .eq("facility_id", facility)
    .eq("month", month);
  if (error) throw new Error(`Could not read salaries (${error.code})`);
  return z.array(salaryWithName).parse(data);
}

export async function getSalary(id: string): Promise<SalaryWithName | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("salaries")
    .select(`${salaryColumns}, employees(name, job_title)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not read the salary (${error.code})`);
  return data ? salaryWithName.parse(data) : null;
}

type Saved = { result: AccountsResult; id?: string; waiting?: boolean };

export async function recordSalary(employeeId: string, input: SalaryInput): Promise<Saved> {
  if (!isId(employeeId) || !isId(input.account)) return { result: "account" };
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("salaries")
    .insert({
      facility_id: facility,
      employee_id: employeeId,
      month: `${input.month}-01`,
      overtime: input.overtime,
      leave_deduction: input.leaveDeduction,
      pf: input.pf,
      esi: input.esi,
      professional_tax: input.professionalTax,
      tds: input.tds,
      advance_recovery: input.advanceRecovery,
      other_deduction: input.otherDeduction,
      note: input.note,
      paid_on: input.paidOn,
      account_id: input.account,
      method: input.method,
      reference: input.reference,
    })
    .select("id, status")
    .single();
  const result = accountsResult(error);
  if (result !== "saved" || !data) return { result: result === "saved" ? "failed" : result };
  return { result, id: String(data.id), waiting: data.status === "waiting_approval" };
}

export async function recordAdvance(employeeId: string, input: AdvanceInput): Promise<Saved> {
  if (!isId(employeeId) || !isId(input.account)) return { result: "account" };
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("staff_advances")
    .insert({
      facility_id: facility,
      employee_id: employeeId,
      given_on: input.givenOn,
      account_id: input.account,
      amount: input.amount,
      method: input.method,
      note: input.note,
    })
    .select("id, status")
    .single();
  const result = accountsResult(error);
  if (result !== "saved" || !data) return { result: result === "saved" ? "failed" : result };
  return { result, id: String(data.id), waiting: data.status === "waiting_approval" };
}

async function update(
  table: "employees" | "salaries" | "staff_advances",
  id: string,
  change: Record<string, string | boolean | null>,
): Promise<AccountsResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from(table).update(change).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return accountsResult(error);
}

/** A super admin approves (paid) or rejects (with a reason) a waiting salary or advance. */
export const decideStaffPayment = (table: "salaries" | "staff_advances", id: string, approve: boolean, reason: string | null) =>
  update(table, id, approve ? { status: "paid", reason: null } : { status: "rejected", reason });
export const cancelStaffPayment = (table: "salaries" | "staff_advances", id: string, reason: string) =>
  update(table, id, { status: "cancelled", reason });

const waitingSalary = salarySchema.pick({ id: true, employee_id: true, month: true, net: true, paid_on: true, created_by: true }).extend({
  employees: z.object({ name: z.string() }),
});
const waitingAdvance = advanceSchema.pick({ id: true, employee_id: true, amount: true, given_on: true, created_by: true }).extend({
  employees: z.object({ name: z.string() }),
});

/** Salaries and advances waiting for a super admin, oldest first. */
export async function listWaitingStaffPayments() {
  const supabase = await createStaffClient();
  const [salaries, advances] = await Promise.all([
    supabase
      .from("salaries")
      .select("id, employee_id, month, net, paid_on, created_by, employees(name)")
      .eq("facility_id", facility)
      .eq("status", "waiting_approval")
      .order("created_at"),
    supabase
      .from("staff_advances")
      .select("id, employee_id, amount, given_on, created_by, employees(name)")
      .eq("facility_id", facility)
      .eq("status", "waiting_approval")
      .order("created_at"),
  ]);
  if (salaries.error || advances.error) throw new Error("Could not read salaries waiting for approval");
  return { salaries: z.array(waitingSalary).parse(salaries.data), advances: z.array(waitingAdvance).parse(advances.data) };
}
