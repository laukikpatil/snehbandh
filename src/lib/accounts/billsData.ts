import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import { createStaffClient } from "@/lib/supabase/server";
import { accountsResult, isId, type AccountsResult } from "./accountsData";
import { looksLikeSameBill, type BillInput, type BillPaymentInput, type SubmissionInput } from "./billForms";

// Reading and recording bills, their payments, approvals and the accounts
// inbox, as the signed-in staff member. The database decides who may do what
// (supabase/migrations/*_accounts_bills.sql); bill photos live in the private
// "bills" bucket.

const facility = organisation.facilityId;

const paymentSchema = z.object({
  id: z.string(),
  bill_id: z.string(),
  paid_on: z.string(),
  account_id: z.string(),
  amount: z.number(),
  method: z.enum(["cash", "upi", "bank", "cheque", "card"]),
  reference: z.string().nullable(),
  status: z.enum(["waiting_approval", "paid", "rejected", "cancelled"]),
  reason: z.string().nullable(),
  decided_by: z.string().nullable(),
  created_by: z.string(),
  created_at: z.string(),
});
export type BillPayment = z.infer<typeof paymentSchema>;

const billSchema = z.object({
  id: z.string(),
  vendor: z.string(),
  bill_number: z.string().nullable(),
  bill_date: z.string(),
  due_date: z.string().nullable(),
  category_id: z.string(),
  description: z.string(),
  amount: z.number(),
  gst_amount: z.number().nullable(),
  vendor_gstin: z.string().nullable(),
  photo_path: z.string().nullable(),
  status: z.enum(["open", "cancelled"]),
  cancel_reason: z.string().nullable(),
  created_by: z.string(),
  bill_payments: z.array(paymentSchema),
});
export type Bill = z.infer<typeof billSchema>;

const billColumns =
  "id, vendor, bill_number, bill_date, due_date, category_id, description, amount, gst_amount, vendor_gstin, photo_path, status, cancel_reason, created_by, bill_payments(id, bill_id, paid_on, account_id, amount, method, reference, status, reason, decided_by, created_by, created_at)";

/** Bills dated on or after `from`, plus any older bill still open, newest first. */
export async function listBills(from: string): Promise<Bill[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("bills")
    .select(billColumns)
    .eq("facility_id", facility)
    .or(`bill_date.gte.${from},status.eq.open`)
    .order("bill_date", { ascending: false })
    .limit(300);
  if (error) throw new Error(`Could not read bills (${error.code})`);
  return z.array(billSchema).parse(data);
}

export async function getBill(id: string): Promise<Bill | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("bills").select(billColumns).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not read the bill (${error.code})`);
  return data ? billSchema.parse(data) : null;
}

/** Open bills that look like this one (same vendor, number and amount). */
export async function findSameBills(input: Pick<BillInput, "vendor" | "billNumber" | "amount">): Promise<Bill[]> {
  if (!input.billNumber) return [];
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("bills")
    .select(billColumns)
    .eq("facility_id", facility)
    .eq("status", "open")
    .eq("amount", input.amount)
    .ilike("bill_number", input.billNumber.replace(/[%_\\]/g, "\\$&"));
  if (error) throw new Error(`Could not check for the same bill (${error.code})`);
  return z
    .array(billSchema)
    .parse(data)
    .filter((b) => looksLikeSameBill(input, b));
}

/** Stores a JPEG in the private bills bucket; returns its name. */
async function storePhoto(file: Blob): Promise<string | null> {
  const supabase = await createStaffClient();
  const path = `${randomUUID()}.jpg`;
  // Sent as plain bytes (a Blob would be wrapped in a multipart form).
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { error } = await supabase.storage.from("bills").upload(path, bytes, { contentType: "image/jpeg", upsert: false });
  return error ? null : path;
}

/** A bill photo's bytes, for accounts staff only. */
export async function readBillPhoto(path: string): Promise<Blob | null> {
  if (!/^[0-9a-f-]{36}\.jpg$/.test(path)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase.storage.from("bills").download(path);
  return error ? null : data;
}

type Saved = { result: AccountsResult; id?: string; waiting?: boolean };

/** Records a bill (with its photo, or the inbox photo it came from), and its payment if paid now. */
export async function recordBill(input: BillInput, photo: Blob | null, submissionId: string | null): Promise<Saved> {
  if (submissionId !== null && !isId(submissionId)) return { result: "submissionClosed" };
  const photoPath = photo && !submissionId ? await storePhoto(photo) : null;
  if (photo && !submissionId && !photoPath) return { result: "failed" };
  const supabase = await createStaffClient();
  const { data, error } = await supabase.rpc("record_bill", {
    p_facility: facility,
    p_vendor: input.vendor,
    p_bill_number: input.billNumber,
    p_bill_date: input.billDate,
    p_due_date: input.dueDate,
    p_category: input.category,
    p_description: input.description,
    p_amount: input.amount,
    p_gst_amount: input.gstAmount,
    p_vendor_gstin: input.gstin,
    p_photo_path: photoPath,
    p_submission: submissionId,
    p_paid_on: input.payment?.paidOn ?? null,
    p_account: input.payment?.account ?? null,
    p_method: input.payment?.method ?? null,
    p_reference: input.payment?.reference ?? null,
  });
  const result = accountsResult(error);
  if (result !== "saved") return { result };
  const saved = z.object({ bill_id: z.string(), payment_status: z.string().nullable() }).parse(data);
  return { result, id: saved.bill_id, waiting: saved.payment_status === "waiting_approval" };
}

export async function recordBillPayment(billId: string, input: BillPaymentInput): Promise<Saved> {
  if (!isId(billId) || !isId(input.account)) return { result: "account" };
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("bill_payments")
    .insert({
      facility_id: facility,
      bill_id: billId,
      paid_on: input.paidOn,
      account_id: input.account,
      amount: input.amount,
      method: input.method,
      reference: input.reference,
    })
    .select("id, status")
    .single();
  const result = accountsResult(error);
  if (result !== "saved" || !data) return { result: result === "saved" ? "failed" : result };
  return { result, id: String(data.id), waiting: data.status === "waiting_approval" };
}

async function update(
  table: "bills" | "bill_payments" | "bill_submissions",
  id: string,
  change: Record<string, string | null>,
): Promise<AccountsResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from(table).update(change).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return accountsResult(error);
}

/** A super admin approves (paid) or rejects (with a reason) a payment waiting for approval. */
export const decidePayment = (id: string, approve: boolean, reason: string | null) =>
  update("bill_payments", id, approve ? { status: "paid", reason: null } : { status: "rejected", reason });
export const cancelBillPayment = (id: string, reason: string) =>
  update("bill_payments", id, { status: "cancelled", reason });
export const cancelBill = (id: string, reason: string) => update("bills", id, { status: "cancelled", cancel_reason: reason });
export const closeSubmission = (id: string, reason: string) =>
  update("bill_submissions", id, { status: "not_needed", close_reason: reason });

const waitingSchema = paymentSchema.extend({
  bills: z.object({ vendor: z.string(), description: z.string() }),
});
export type WaitingPayment = z.infer<typeof waitingSchema>;

/** Payments waiting for a super admin's approval, oldest first. */
export async function listWaitingPayments(): Promise<WaitingPayment[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("bill_payments")
    .select(
      "id, bill_id, paid_on, account_id, amount, method, reference, status, reason, decided_by, created_by, created_at, bills(vendor, description)",
    )
    .eq("facility_id", facility)
    .eq("status", "waiting_approval")
    .order("created_at");
  if (error) throw new Error(`Could not read payments waiting for approval (${error.code})`);
  return z.array(waitingSchema).parse(data);
}

// The accounts inbox ---------------------------------------------------------

const submissionSchema = z.object({
  id: z.string(),
  photo_path: z.string(),
  note: z.string(),
  amount: z.number().nullable(),
  status: z.enum(["new", "recorded", "not_needed"]),
  bill_id: z.string().nullable(),
  close_reason: z.string().nullable(),
  submitted_by: z.string(),
  created_at: z.string(),
});
export type Submission = z.infer<typeof submissionSchema>;
const submissionColumns = "id, photo_path, note, amount, status, bill_id, close_reason, submitted_by, created_at";

/** Sends a bill photo with a note to the accounts inbox. */
export async function sendBill(photo: Blob, input: SubmissionInput): Promise<AccountsResult> {
  const path = await storePhoto(photo);
  if (!path) return "failed";
  const supabase = await createStaffClient();
  const { error } = await supabase
    .from("bill_submissions")
    .insert({ facility_id: facility, photo_path: path, note: input.note, amount: input.amount });
  return accountsResult(error);
}

/** Sent bills: new ones for the accounts inbox, or everything one person sent. */
export async function listSubmissions(filter: { status: "new" } | { sentBy: string }): Promise<Submission[]> {
  const supabase = await createStaffClient();
  const query = supabase.from("bill_submissions").select(submissionColumns).eq("facility_id", facility);
  const { data, error } = await ("status" in filter
    ? query.eq("status", "new").order("created_at")
    : query.eq("submitted_by", filter.sentBy).order("created_at", { ascending: false }).limit(50));
  if (error) throw new Error(`Could not read sent bills (${error.code})`);
  return z.array(submissionSchema).parse(data);
}

export async function getSubmission(id: string): Promise<Submission | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("bill_submissions").select(submissionColumns).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not read the sent bill (${error.code})`);
  return data ? submissionSchema.parse(data) : null;
}
