import "server-only";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import { createStaffClient } from "@/lib/supabase/server";
import { accountsResult, isId, type AccountsResult } from "./accountsData";
import type { CashCount, LineSource } from "./balanceForms";
import { handoverLineSchema, paidSalarySchema, type HandoverLine, type PaidSalary } from "./handover";
import type { StatementLine } from "./statementParse";

// Cash counts, bank statements, closing the books and the accountant's
// hand-over, as the signed-in staff member. The database lets only accounts
// staff read or record, and only super admins close a month
// (supabase/migrations/*_accounts_balances.sql).

const facility = organisation.facilityId;

/** The last day of the last closed month, or null while none is closed. */
export async function getClosedUntil(): Promise<string | null> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("accounts_settings")
    .select("closed_until")
    .eq("facility_id", facility)
    .maybeSingle();
  if (error) throw new Error(`Could not read when the books were closed (${error.code})`);
  return z.object({ closed_until: z.string().nullable() }).nullable().parse(data)?.closed_until ?? null;
}

/** Closes the books up to the end of a month. Super admins only. */
export async function closeBooks(until: string): Promise<AccountsResult> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("accounts_settings")
    .update({ closed_until: until })
    .eq("facility_id", facility)
    .select("facility_id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return accountsResult(error);
}

// Cash counts -------------------------------------------------------------------

const countSchema = z.object({
  id: z.string(),
  account_id: z.string(),
  counted_on: z.string(),
  counted: z.number(),
  book_balance: z.coerce.number(),
  difference: z.coerce.number(),
  note: z.string().nullable(),
  created_by: z.string(),
});
export type CashCountRow = z.infer<typeof countSchema>;
const countColumns = "id, account_id, counted_on, counted, book_balance, difference, note, created_by";

export async function listCashCounts(limit = 24): Promise<CashCountRow[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("cash_counts")
    .select(countColumns)
    .eq("facility_id", facility)
    .order("counted_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not read the cash counts (${error.code})`);
  return z.array(countSchema).parse(data);
}

export async function recordCashCount(count: CashCount): Promise<AccountsResult> {
  if (!isId(count.account)) return "account";
  const supabase = await createStaffClient();
  const { error } = await supabase.from("cash_counts").insert({
    facility_id: facility,
    account_id: count.account,
    counted_on: count.date,
    counted: count.counted,
    note: count.note,
  });
  return accountsResult(error);
}

// Bank statements -----------------------------------------------------------------

const statementLineSchema = z.object({
  id: z.string(),
  line_date: z.string(),
  amount_paise: z.coerce.number(),
  description: z.string(),
  reference: z.string().nullable(),
  matched_source: z.enum(["entry", "stay_payment", "bill_payment", "salary", "advance"]).nullable(),
  matched_id: z.string().nullable(),
  set_aside_reason: z.string().nullable(),
});
export type BankStatementLine = z.infer<typeof statementLineSchema>;

export async function listStatementLines(account: string, from: string, to: string): Promise<BankStatementLine[]> {
  if (!isId(account)) return [];
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("bank_statement_lines")
    .select("id, line_date, amount_paise, description, reference, matched_source, matched_id, set_aside_reason")
    .eq("account_id", account)
    .gte("line_date", from)
    .lte("line_date", to)
    .order("line_date")
    .order("uploaded_at");
  if (error) throw new Error(`Could not read the statement (${error.code})`);
  return z.array(statementLineSchema).parse(data);
}

/** How many statement lines of each bank account up to a day are neither paired nor set aside. */
export async function countUnpaired(until: string): Promise<Map<string, number>> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("bank_statement_lines")
    .select("account_id")
    .eq("facility_id", facility)
    .lte("line_date", until)
    .is("matched_id", null)
    .is("set_aside_reason", null);
  if (error) throw new Error(`Could not read the statement (${error.code})`);
  const counts = new Map<string, number>();
  for (const row of z.array(z.object({ account_id: z.string() })).parse(data)) {
    counts.set(row.account_id, (counts.get(row.account_id) ?? 0) + 1);
  }
  return counts;
}

/** Which bank accounts have any statement line in a month. */
export async function accountsWithStatement(from: string, to: string): Promise<Set<string>> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("bank_statement_lines")
    .select("account_id")
    .eq("facility_id", facility)
    .gte("line_date", from)
    .lte("line_date", to);
  if (error) throw new Error(`Could not read the statement (${error.code})`);
  return new Set(z.array(z.object({ account_id: z.string() })).parse(data).map((r) => r.account_id));
}

export type AddedLines = { added: number; skipped: number; paired: number };

export async function addStatementLines(
  account: string,
  lines: StatementLine[],
): Promise<{ result: AccountsResult; added?: AddedLines }> {
  if (!isId(account)) return { result: "account" };
  const supabase = await createStaffClient();
  const { data, error } = await supabase.rpc("add_statement_lines", {
    p_account: account,
    p_lines: lines.map((l) => ({
      date: l.date,
      amount_paise: l.amountPaise,
      description: l.description,
      reference: l.reference,
      balance_paise: l.balancePaise,
    })),
  });
  const result = accountsResult(error);
  if (result !== "saved") return { result };
  return { result, added: z.object({ added: z.number(), skipped: z.number(), paired: z.number() }).parse(data) };
}

export async function pairAgain(account: string): Promise<{ result: AccountsResult; paired?: number }> {
  if (!isId(account)) return { result: "account" };
  const supabase = await createStaffClient();
  const { data, error } = await supabase.rpc("pair_statement_lines", { p_account: account });
  const result = accountsResult(error);
  return result === "saved" ? { result, paired: z.number().parse(data) } : { result };
}

async function updateLine(id: string, fields: Record<string, string | null>): Promise<AccountsResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("bank_statement_lines").update(fields).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return accountsResult(error);
}

export const pairLine = (id: string, source: LineSource, lineId: string) =>
  updateLine(id, { matched_source: source, matched_id: lineId, set_aside_reason: null });
export const unpairLine = (id: string) => updateLine(id, { matched_source: null, matched_id: null });
export const setLineAside = (id: string, reason: string | null) =>
  updateLine(id, reason ? { matched_source: null, matched_id: null, set_aside_reason: reason } : { set_aside_reason: null });

// Hand-over -------------------------------------------------------------------------

export async function readHandover(from: string, to: string): Promise<HandoverLine[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.rpc("handover_lines", { p_facility: facility, p_from: from, p_to: to });
  if (error) throw new Error(`Could not read the hand-over (${error.code})`);
  return z.array(handoverLineSchema).parse(data);
}

export async function listPaidSalaries(from: string, to: string): Promise<PaidSalary[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("salaries")
    .select(
      "month, base, overtime, leave_deduction, pf, esi, professional_tax, tds, advance_recovery, other_deduction, net, paid_on, method, reference, employees(name)",
    )
    .eq("facility_id", facility)
    .eq("status", "paid")
    .gte("paid_on", from)
    .lte("paid_on", to)
    .order("paid_on");
  if (error) throw new Error(`Could not read the salaries (${error.code})`);
  return z.array(paidSalarySchema).parse(data);
}
