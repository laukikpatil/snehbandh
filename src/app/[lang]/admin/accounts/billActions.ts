"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { parseReason } from "@/lib/accounts/accountForms";
import type { AccountsResult } from "@/lib/accounts/accountsData";
import { billProgress, parseBill, parseBillPayment, parseSubmission } from "@/lib/accounts/billForms";
import {
  cancelBill,
  cancelBillPayment,
  closeSubmission,
  decidePayment,
  findSameBills,
  getBill,
  recordBill,
  recordBillPayment,
  sendBill,
} from "@/lib/accounts/billsData";
import { looksLikeJpeg } from "@/lib/content/contentForms";
import { plainDate, todayInIndia } from "@/lib/dates";
import { readForm } from "@/lib/forms/runForm";
import { formatRupees } from "@/lib/money";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, canSeeAccounts } from "@/lib/staff/roles";
import type { AccountsFormState } from "./actions";

// The bills forms and buttons. The database checks who may do what again.

const problem = (values: Record<string, string>, attempt: number, result: AccountsResult): AccountsFormState => ({
  status: "problem",
  errors: {},
  values,
  attempt,
  result: result === "saved" ? "failed" : result,
});

/** The photo sent with a form: missing (null), unusable ("photoTooBig" / "photoNotImage"), or the image. */
async function readPhoto(formData: FormData): Promise<Blob | null | "photoTooBig" | "photoNotImage"> {
  const file = formData.get("photo");
  if (!(file instanceof Blob) || file.size === 0) return null;
  if (file.size > 3 * 1024 * 1024) return "photoTooBig";
  return looksLikeJpeg(new Uint8Array(await file.slice(0, 4).arrayBuffer())) ? file : "photoNotImage";
}

const billFields = [
  "from",
  "vendor",
  "billNumber",
  "billDate",
  "dueDate",
  "category",
  "description",
  "amount",
  "gstAmount",
  "gstin",
  "paidNow",
  "paidOn",
  "account",
  "method",
  "reference",
  "sameAnyway",
];

export async function saveBill(lang: string, previous: AccountsFormState, formData: FormData): Promise<AccountsFormState> {
  const values = readForm(formData, billFields);
  const attempt = previous.attempt + 1;
  const me = await requireStaff(lang);
  if (!canSeeAccounts(me) || !isLocale(lang)) return problem(values, attempt, "notAllowed");
  const submission = values.from ? values.from : null;
  const photo = submission ? null : await readPhoto(formData);
  const parsed = parseBill(values, todayInIndia(new Date()));
  if (!parsed.ok || typeof photo === "string") {
    const errors = { ...(parsed.ok ? {} : parsed.errors), ...(typeof photo === "string" ? { photo: photo } : {}) };
    return { status: "invalid", errors, values, attempt };
  }
  if (!parsed.value.sameAnyway) {
    const same = await findSameBills(parsed.value);
    if (same.length > 0) {
      const text = (await getDictionary(lang)).admin.bills.form;
      return {
        status: "problem",
        errors: {},
        values,
        attempt,
        warning: {
          heading: text.sameHeading,
          text: text.sameIntro
            .replace("{vendor}", parsed.value.vendor)
            .replace("{number}", parsed.value.billNumber ?? "")
            .replace("{amount}", formatRupees(parsed.value.amount)),
          links: same.map((b) => ({
            href: `/${lang}/admin/accounts/bills/${b.id}`,
            label: text.sameLink.replace("{date}", plainDate(b.bill_date)),
          })),
        },
      };
    }
  }
  const saved = await recordBill(parsed.value, photo, submission);
  if (saved.result !== "saved" || !saved.id) return problem(values, attempt, saved.result);
  redirect(`/${lang}/admin/accounts/bills/${saved.id}${saved.waiting ? "?waiting=1" : ""}`);
}

export async function payBill(lang: string, billId: string, previous: AccountsFormState, formData: FormData) {
  const values = readForm(formData, ["paidOn", "account", "amount", "method", "reference"]);
  const attempt = previous.attempt + 1;
  const me = await requireStaff(lang);
  if (!canSeeAccounts(me)) return problem(values, attempt, "notAllowed");
  const bill = await getBill(billId);
  if (!bill) return problem(values, attempt, "notAllowed");
  const { left } = billProgress(bill.amount, bill.bill_payments);
  const parsed = parseBillPayment(values, todayInIndia(new Date()), left);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt } satisfies AccountsFormState;
  const saved = await recordBillPayment(billId, parsed.value);
  if (saved.result !== "saved") return problem(values, attempt, saved.result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt } satisfies AccountsFormState;
}

type Change = (id: string, reason: string) => Promise<AccountsResult>;

async function withReason(
  lang: string,
  who: "accounts" | "superAdmin",
  change: Change,
  id: string,
  previous: AccountsFormState,
  formData: FormData,
): Promise<AccountsFormState> {
  const values = readForm(formData, ["reason"]);
  const attempt = previous.attempt + 1;
  const me = await requireStaff(lang);
  if (!(who === "superAdmin" ? canManageStaff(me.role) : canSeeAccounts(me))) return problem(values, attempt, "notAllowed");
  const parsed = parseReason(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await change(id, parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}

export async function rejectPayment(lang: string, id: string, previous: AccountsFormState, formData: FormData) {
  return withReason(lang, "superAdmin", (paymentId, reason) => decidePayment(paymentId, false, reason), id, previous, formData);
}

export async function cancelPayment(lang: string, id: string, previous: AccountsFormState, formData: FormData) {
  return withReason(lang, "accounts", cancelBillPayment, id, previous, formData);
}

export async function cancelWholeBill(lang: string, id: string, previous: AccountsFormState, formData: FormData) {
  return withReason(lang, "accounts", cancelBill, id, previous, formData);
}

export async function dismissSubmission(lang: string, id: string, previous: AccountsFormState, formData: FormData) {
  return withReason(lang, "accounts", closeSubmission, id, previous, formData);
}

export type ApproveState = { attempt: number; result?: Exclude<AccountsResult, "saved"> };

export async function approvePayment(lang: string, id: string, previous: ApproveState): Promise<ApproveState> {
  const attempt = previous.attempt + 1;
  const me = await requireStaff(lang);
  if (!canManageStaff(me.role)) return { attempt, result: "notAllowed" };
  const result = await decidePayment(id, true, null);
  if (result !== "saved") return { attempt, result };
  refresh();
  return { attempt };
}

/** Any staff member sends a bill photo to the accounts inbox. */
export async function sendBillPhoto(lang: string, previous: AccountsFormState, formData: FormData): Promise<AccountsFormState> {
  const values = readForm(formData, ["note", "amount"]);
  const attempt = previous.attempt + 1;
  await requireStaff(lang);
  const photo = await readPhoto(formData);
  const parsed = parseSubmission(values);
  const photoError = photo === null ? "photoMissing" : typeof photo === "string" ? photo : null;
  if (!parsed.ok || photoError) {
    const errors = { ...(parsed.ok ? {} : parsed.errors), ...(photoError ? { photo: photoError } : {}) };
    return { status: "invalid", errors, values, attempt };
  }
  const result = await sendBill(photo as Blob, parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt };
}
