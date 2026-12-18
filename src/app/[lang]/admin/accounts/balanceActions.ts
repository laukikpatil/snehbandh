"use server";

import { refresh } from "next/cache";
import { defaultLocale, isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { parseReason } from "@/lib/accounts/accountForms";
import { parseCashCount, parseClose, parsePairing } from "@/lib/accounts/balanceForms";
import {
  addStatementLines,
  closeBooks,
  pairAgain,
  pairLine,
  recordCashCount,
  setLineAside,
  unpairLine,
} from "@/lib/accounts/balancesData";
import { looksLikeExcel, parseStatement } from "@/lib/accounts/statementParse";
import { todayInIndia } from "@/lib/dates";
import { readForm } from "@/lib/forms/runForm";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, canSeeAccounts } from "@/lib/staff/roles";
import type { AccountsFormState } from "./actions";
import type { ApproveState } from "./billActions";

// Counting the cash, bank statements and closing a month. The database checks
// who may do what again.

const MAX_STATEMENT_BYTES = 1024 * 1024;

async function allowed(lang: string, superAdmin = false): Promise<boolean> {
  const me = await requireStaff(lang);
  return superAdmin ? canManageStaff(me.role) : canSeeAccounts(me);
}

const problem = (values: Record<string, string>, attempt: number, result: AccountsFormState["result"]): AccountsFormState => ({
  status: "problem",
  errors: {},
  values,
  attempt,
  result: result ?? "failed",
});

export async function saveCashCount(lang: string, previous: AccountsFormState, formData: FormData): Promise<AccountsFormState> {
  const values = readForm(formData, ["date", "account", "counted", "note"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang))) return problem(values, attempt, "notAllowed");
  const parsed = parseCashCount(values, todayInIndia(new Date()));
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await recordCashCount(parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}

export async function uploadStatement(
  lang: string,
  account: string,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const attempt = previous.attempt + 1;
  const invalid = (code: string): AccountsFormState => ({ status: "invalid", errors: { statement: code }, values: {}, attempt });
  if (!(await allowed(lang))) return problem({}, attempt, "notAllowed");
  const file = formData.get("statement");
  if (!(file instanceof File) || file.size === 0) return invalid("fileMissing");
  if (file.size > MAX_STATEMENT_BYTES) return invalid("fileTooBig");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (looksLikeExcel(bytes)) return invalid("statementExcel");
  const parsed = parseStatement(new TextDecoder().decode(bytes));
  if (!parsed.ok) return invalid(parsed.error);
  const saved = await addStatementLines(account, parsed.lines);
  if (saved.result !== "saved" || !saved.added) return problem({}, attempt, saved.result === "saved" ? "failed" : saved.result);
  const dict = await getDictionary(isLocale(lang) ? lang : defaultLocale);
  refresh();
  return {
    status: "saved",
    errors: {},
    values: {},
    attempt,
    savedText: dict.admin.balances.bank.added
      .replace("{added}", String(saved.added.added))
      .replace("{skipped}", String(saved.added.skipped))
      .replace("{paired}", String(saved.added.paired)),
  };
}

export async function pairStatementLine(
  lang: string,
  lineId: string,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  // Each line on the page has its own form, so its field names carry the line's id.
  const field = `line-${lineId}`;
  const values = readForm(formData, [field]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang))) return problem(values, attempt, "notAllowed");
  const parsed = parsePairing({ line: values[field] ?? "" });
  if (!parsed.ok) return { status: "invalid", errors: { [field]: parsed.errors.line }, values, attempt };
  const result = await pairLine(lineId, parsed.value.source, parsed.value.id);
  if (result !== "saved") return problem(values, attempt, result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}

export async function setStatementLineAside(
  lang: string,
  lineId: string,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const field = `reason-${lineId}`;
  const values = readForm(formData, [field]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang))) return problem(values, attempt, "notAllowed");
  const parsed = parseReason({ reason: values[field] ?? "" });
  if (!parsed.ok) return { status: "invalid", errors: { [field]: parsed.errors.reason }, values, attempt };
  const result = await setLineAside(lineId, parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}

async function lineButton(lang: string, previous: ApproveState, work: () => Promise<string>): Promise<ApproveState> {
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang))) return { attempt, result: "notAllowed" };
  const result = await work();
  if (result !== "saved") return { attempt, result: result as NonNullable<ApproveState["result"]> };
  refresh();
  return { attempt };
}

export async function unpairStatementLine(lang: string, lineId: string, previous: ApproveState): Promise<ApproveState> {
  return lineButton(lang, previous, () => unpairLine(lineId));
}

export async function undoSetAside(lang: string, lineId: string, previous: ApproveState): Promise<ApproveState> {
  return lineButton(lang, previous, () => setLineAside(lineId, null));
}

export async function pairStatementAgain(lang: string, account: string, previous: ApproveState): Promise<ApproveState> {
  return lineButton(lang, previous, async () => (await pairAgain(account)).result);
}

/** Closes the books up to `until`, the last day of the month being closed. */
export async function closeMonth(
  lang: string,
  until: string,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const values = readForm(formData, ["confirm"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, true))) return problem(values, attempt, "notAllowed");
  const parsed = parseClose(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await closeBooks(until);
  if (result !== "saved") return problem(values, attempt, result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}
