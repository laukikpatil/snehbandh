import "server-only";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import { createStaffClient } from "@/lib/supabase/server";
import type { CategoryInput, Income, MoneyAccountInput, SettingsInput, Transfer } from "./accountForms";

// Reading and recording the accounts as the signed-in staff member. The
// database lets only accounts staff (super admins and staff with the accounts
// mark) read or record, and only super admins change the settings
// (supabase/migrations/*_accounts_foundations.sql).

export type AccountsResult =
  | "saved"
  | "future"
  | "account"
  | "category"
  | "locked"
  | "duplicate"
  | "overpaid"
  | "billCancelled"
  | "ownPayment"
  | "billHasPayments"
  | "submissionClosed"
  | "employee"
  | "month"
  | "salaryRecorded"
  | "tooMuchLeave"
  | "advanceTooMuch"
  | "advanceRecovered"
  | "monthClosed"
  | "countNote"
  | "closeBackwards"
  | "closeMonthEnd"
  | "closeTooSoon"
  | "closeWaiting"
  | "matchAmount"
  | "statementTooLong"
  | "notAllowed"
  | "failed";

const hints: Record<string, AccountsResult> = {
  future: "future",
  account: "account",
  category: "category",
  entry_locked: "locked",
  bill_locked: "locked",
  payment_locked: "locked",
  overpaid: "overpaid",
  bill_cancelled: "billCancelled",
  own_payment: "ownPayment",
  bill_has_payments: "billHasPayments",
  submission_closed: "submissionClosed",
  employee: "employee",
  month: "month",
  salary_recorded: "salaryRecorded",
  too_much_leave: "tooMuchLeave",
  advance_too_much: "advanceTooMuch",
  advance_recovered: "advanceRecovered",
  month_closed: "monthClosed",
  count_note: "countNote",
  close_backwards: "closeBackwards",
  close_month_end: "closeMonthEnd",
  close_too_soon: "closeTooSoon",
  close_waiting: "closeWaiting",
  match_amount: "matchAmount",
  statement_too_long: "statementTooLong",
};

export function accountsResult(error: { code?: string; hint?: string | null } | null): AccountsResult {
  if (!error) return "saved";
  if (error.hint && hints[error.hint]) return hints[error.hint];
  if (error.code === "23505") return "duplicate";
  if (error.code === "42501") return "notAllowed";
  return "failed";
}

export const isId = (id: string) => z.uuid().safeParse(id).success;
const facility = organisation.facilityId;

const accountSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["cash", "bank"]),
  last_digits: z.string().nullable(),
  opening_balance: z.number(),
  opening_date: z.string(),
  active: z.boolean(),
});
export type MoneyAccount = z.infer<typeof accountSchema>;

const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  direction: z.enum(["in", "out"]),
  active: z.boolean(),
});
export type MoneyCategory = z.infer<typeof categorySchema>;

const settingsSchema = z.object({
  approval_limit: z.number(),
  stay_cash_account: z.string().nullable(),
  stay_bank_account: z.string().nullable(),
});
export type AccountsSettings = z.infer<typeof settingsSchema>;

const entrySchema = z.object({
  id: z.string(),
  kind: z.enum(["income", "transfer"]),
  entry_date: z.string(),
  account_id: z.string(),
  to_account_id: z.string().nullable(),
  category_id: z.string().nullable(),
  amount: z.number(),
  party: z.string().nullable(),
  description: z.string(),
  method: z.enum(["cash", "upi", "bank", "cheque", "card", "online"]).nullable(),
  reference: z.string().nullable(),
  status: z.enum(["recorded", "cancelled"]),
  cancel_reason: z.string().nullable(),
  created_by: z.string(),
  created_at: z.string(),
});
export type MoneyEntry = z.infer<typeof entrySchema>;

const lineSchema = z.object({
  line_date: z.string(),
  amount: z.number(),
  source: z.enum(["entry", "stay_payment", "bill_payment", "salary", "advance"]),
  source_id: z.string(),
  line_id: z.string().optional(),
  description: z.string().nullable(),
  party: z.string().nullable(),
  category: z.string().nullable(),
  balance: z.number(),
});
export type CashBookLine = z.infer<typeof lineSchema>;

const cashBookSchema = z.object({ opening: z.number(), lines: z.array(lineSchema) });
export type CashBook = z.infer<typeof cashBookSchema>;

export async function listAccounts(): Promise<MoneyAccount[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("money_accounts")
    .select("id, name, kind, last_digits, opening_balance, opening_date, active")
    .eq("facility_id", facility)
    .order("kind", { ascending: false })
    .order("name");
  if (error) throw new Error(`Could not read the accounts (${error.code})`);
  return z.array(accountSchema).parse(data);
}

export async function listCategories(): Promise<MoneyCategory[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("money_categories")
    .select("id, name, direction, active")
    .eq("facility_id", facility)
    .order("name");
  if (error) throw new Error(`Could not read the categories (${error.code})`);
  return z.array(categorySchema).parse(data);
}

export async function getSettings(): Promise<AccountsSettings | null> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("accounts_settings")
    .select("approval_limit, stay_cash_account, stay_bank_account")
    .eq("facility_id", facility)
    .maybeSingle();
  if (error) throw new Error(`Could not read the accounts settings (${error.code})`);
  return data ? settingsSchema.parse(data) : null;
}

/** Each account's balance at the end of `on` (YYYY-MM-DD). */
export async function readBalances(on: string): Promise<Map<string, number>> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.rpc("account_balances", { p_facility: facility, p_on: on });
  if (error) throw new Error(`Could not read the balances (${error.code})`);
  const rows = z.array(z.object({ account_id: z.string(), balance: z.coerce.number() })).parse(data);
  return new Map(rows.map((r) => [r.account_id, r.balance]));
}

/** Money in and out of one account between two dates, with running balances. */
export async function readCashBook(accountId: string, from: string, to: string): Promise<CashBook | null> {
  if (!isId(accountId)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase.rpc("cash_book", { p_account: accountId, p_from: from, p_to: to });
  if (error) throw new Error(`Could not read the cash book (${error.code})`);
  return data ? cashBookSchema.parse(data) : null;
}

export async function getEntry(id: string): Promise<MoneyEntry | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("money_entries")
    .select(
      "id, kind, entry_date, account_id, to_account_id, category_id, amount, party, description, method, reference, status, cancel_reason, created_by, created_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not read the entry (${error.code})`);
  return data ? entrySchema.parse(data) : null;
}

type Saved = { result: AccountsResult; id?: string };

async function insertEntry(row: Record<string, unknown>): Promise<Saved> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("money_entries")
    .insert({ facility_id: facility, ...row })
    .select("id")
    .single();
  const result = accountsResult(error);
  return result === "saved" && data ? { result, id: String(data.id) } : { result: result === "saved" ? "failed" : result };
}

export async function recordIncome(income: Income): Promise<Saved> {
  if (!isId(income.account) || !isId(income.category)) return { result: "account" };
  return insertEntry({
    kind: "income",
    entry_date: income.date,
    account_id: income.account,
    category_id: income.category,
    amount: income.amount,
    party: income.party,
    description: income.description,
    method: income.method,
    reference: income.reference,
  });
}

export async function recordTransfer(transfer: Transfer): Promise<Saved> {
  if (!isId(transfer.from) || !isId(transfer.to)) return { result: "account" };
  return insertEntry({
    kind: "transfer",
    entry_date: transfer.date,
    account_id: transfer.from,
    to_account_id: transfer.to,
    amount: transfer.amount,
    description: transfer.description,
    reference: transfer.reference,
  });
}

export async function cancelEntry(id: string, reason: string): Promise<AccountsResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("money_entries")
    .update({ status: "cancelled", cancel_reason: reason })
    .eq("id", id)
    .select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return accountsResult(error);
}

/** Adds an account, or changes one when `id` is given. Super admins only. */
export async function saveAccount(input: MoneyAccountInput, id?: string): Promise<AccountsResult> {
  const supabase = await createStaffClient();
  const fields = {
    name: input.name,
    last_digits: input.lastDigits,
    opening_balance: input.openingBalance,
    opening_date: input.openingDate,
  };
  if (!id) {
    const { error } = await supabase.from("money_accounts").insert({ facility_id: facility, kind: input.kind, ...fields });
    return accountsResult(error);
  }
  if (!isId(id)) return "notAllowed";
  const { data, error } = await supabase.from("money_accounts").update(fields).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return accountsResult(error);
}

async function setActive(table: "money_accounts" | "money_categories", id: string, active: boolean): Promise<AccountsResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from(table).update({ active }).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return accountsResult(error);
}

export const setAccountActive = (id: string, active: boolean) => setActive("money_accounts", id, active);
export const setCategoryActive = (id: string, active: boolean) => setActive("money_categories", id, active);

export async function addCategory(input: CategoryInput): Promise<AccountsResult> {
  const supabase = await createStaffClient();
  const { error } = await supabase
    .from("money_categories")
    .insert({ facility_id: facility, name: input.name, direction: input.direction });
  return accountsResult(error);
}

export async function saveSettings(input: SettingsInput): Promise<AccountsResult> {
  if (!isId(input.stayCashAccount) || !isId(input.stayBankAccount)) return "account";
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("accounts_settings")
    .update({
      approval_limit: input.approvalLimit,
      stay_cash_account: input.stayCashAccount,
      stay_bank_account: input.stayBankAccount,
    })
    .eq("facility_id", facility)
    .select("facility_id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return accountsResult(error);
}
