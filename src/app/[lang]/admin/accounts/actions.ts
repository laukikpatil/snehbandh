"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  parseCategory,
  parseIncome,
  parseMoneyAccount,
  parseReason,
  parseSettings,
  parseTransfer,
} from "@/lib/accounts/accountForms";
import {
  addCategory,
  cancelEntry,
  recordIncome,
  recordTransfer,
  saveAccount,
  saveSettings,
  setAccountActive,
  setCategoryActive,
  type AccountsResult,
} from "@/lib/accounts/accountsData";
import { todayInIndia } from "@/lib/dates";
import { readForm } from "@/lib/forms/runForm";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, canSeeAccounts } from "@/lib/staff/roles";

// Every accounts form and button. The database checks who may do what again.

export type AccountsFormState = {
  status: "idle" | "invalid" | "problem" | "saved";
  errors: Partial<Record<string, string>>;
  values: Record<string, string>;
  attempt: number;
  result?: Exclude<AccountsResult, "saved">;
  /** A question to settle before saving, with links to look at (e.g. a bill that may be recorded already). */
  warning?: { heading: string; text: string; links: { href: string; label: string }[] };
  /** What was done, when it says more than the form's usual "saved" line (e.g. how many lines were added). */
  savedText?: string;
};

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

export async function saveIncome(lang: string, previous: AccountsFormState, formData: FormData): Promise<AccountsFormState> {
  const values = readForm(formData, ["date", "account", "category", "amount", "method", "party", "description", "reference"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "accounts"))) return problem(values, attempt, "notAllowed");
  const parsed = parseIncome(values, todayInIndia(new Date()));
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const saved = await recordIncome(parsed.value);
  if (saved.result !== "saved" || !saved.id) return problem(values, attempt, saved.result);
  redirect(`/${lang}/admin/accounts/entries/${saved.id}`);
}

export async function saveTransfer(lang: string, previous: AccountsFormState, formData: FormData): Promise<AccountsFormState> {
  const values = readForm(formData, ["date", "from", "to", "amount", "description", "reference"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "accounts"))) return problem(values, attempt, "notAllowed");
  const parsed = parseTransfer(values, todayInIndia(new Date()));
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const saved = await recordTransfer(parsed.value);
  if (saved.result !== "saved" || !saved.id) return problem(values, attempt, saved.result);
  redirect(`/${lang}/admin/accounts/entries/${saved.id}`);
}

export async function cancelMoneyEntry(
  lang: string,
  id: string,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const values = readForm(formData, ["reason"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "accounts"))) return problem(values, attempt, "notAllowed");
  const parsed = parseReason(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await cancelEntry(id, parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}

export async function saveAccountsSettings(
  lang: string,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const values = readForm(formData, ["approvalLimit", "stayCashAccount", "stayBankAccount"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "superAdmin"))) return problem(values, attempt, "notAllowed");
  const parsed = parseSettings(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await saveSettings(parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  refresh();
  return { status: "saved", errors: {}, values, attempt };
}

/** Adds an account (no `id`) or changes one. */
export async function saveMoneyAccount(
  lang: string,
  id: string | null,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const values = readForm(formData, ["name", "kind", "lastDigits", "openingBalance", "openingDate"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "superAdmin"))) return problem(values, attempt, "notAllowed");
  const parsed = parseMoneyAccount(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await saveAccount(parsed.value, id ?? undefined);
  if (result !== "saved") return problem(values, attempt, result);
  if (id) redirect(`/${lang}/admin/accounts/settings`);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}

export async function addMoneyCategory(
  lang: string,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const values = readForm(formData, ["categoryName", "direction"]);
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "superAdmin"))) return problem(values, attempt, "notAllowed");
  const parsed = parseCategory({ name: values.categoryName, direction: values.direction });
  if (!parsed.ok) {
    const { name, ...rest } = parsed.errors;
    return { status: "invalid", errors: { ...rest, categoryName: name }, values, attempt };
  }
  const result = await addCategory(parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}

export type ToggleState = { attempt: number; result?: Exclude<AccountsResult, "saved"> };

export async function toggleInUse(
  lang: string,
  table: "account" | "category",
  id: string,
  active: boolean,
  previous: ToggleState,
): Promise<ToggleState> {
  const attempt = previous.attempt + 1;
  if (!(await allowed(lang, "superAdmin"))) return { attempt, result: "notAllowed" };
  const result = table === "account" ? await setAccountActive(id, active) : await setCategoryActive(id, active);
  if (result !== "saved") return { attempt, result };
  refresh();
  return { attempt };
}
