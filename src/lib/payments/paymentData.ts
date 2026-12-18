import "server-only";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import { createStaffClient } from "@/lib/supabase/server";
import type { Payment } from "./paymentForm";

// Reading and recording payments as the signed-in staff member. The database
// gives each payment its receipt number, refuses edits, and lets only super
// admins cancel a receipt.

export type PaymentResult = "saved" | "locked" | "bookingCancelled" | "monthClosed" | "notAllowed" | "failed";

function paymentResult(error: { code?: string; hint?: string | null } | null): PaymentResult {
  if (!error) return "saved";
  if (error.hint === "receipt_locked") return "locked";
  if (error.hint === "booking_cancelled") return "bookingCancelled";
  if (error.hint === "month_closed") return "monthClosed";
  if (error.code === "42501") return "notAllowed";
  return "failed";
}

const receiptSchema = z.object({
  id: z.string(),
  booking_id: z.string(),
  amount: z.number(),
  method: z.enum(["upi", "bank", "cash", "online"]),
  reference: z.string().nullable(),
  paid_on: z.string(),
  payer_name: z.string(),
  covers: z.string().nullable(),
  issued_on: z.string(),
  receipt_number: z.string(),
  status: z.enum(["issued", "cancelled"]),
  cancel_reason: z.string().nullable(),
  created_by: z.string(),
  // The stay as it was when the receipt was issued.
  stay_room: z.string().nullable(),
  stay_bed: z.string().nullable(),
  stay_arrival: z.string().nullable(),
  stay_departure: z.string().nullable(),
});

export type Receipt = z.infer<typeof receiptSchema>;

const columns =
  "id, booking_id, amount, method, reference, paid_on, payer_name, covers, issued_on, receipt_number, status, cancel_reason, created_by, stay_room, stay_bed, stay_arrival, stay_departure";
const isId = (id: string) => z.uuid().safeParse(id).success;

export async function listPaymentsForBooking(bookingId: string): Promise<Receipt[]> {
  if (!isId(bookingId)) return [];
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("payments")
    .select(columns)
    .eq("booking_id", bookingId)
    .order("receipt_number");
  if (error) throw new Error(`Could not read payments (${error.code})`);
  return z.array(receiptSchema).parse(data);
}

/** Receipts issued on or after `from` (YYYY-MM-DD), newest first. */
export async function listRecentPayments(from: string): Promise<Receipt[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("payments")
    .select(columns)
    .eq("facility_id", organisation.facilityId)
    .gte("issued_on", from)
    .order("receipt_number", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not read payments (${error.code})`);
  return z.array(receiptSchema).parse(data);
}

export async function getPayment(id: string): Promise<Receipt | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("payments").select(columns).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not read the receipt (${error.code})`);
  return data ? receiptSchema.parse(data) : null;
}

export async function recordPayment(
  bookingId: string,
  payment: Payment,
): Promise<{ result: PaymentResult; id?: string }> {
  if (!isId(bookingId)) return { result: "notAllowed" };
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("payments")
    .insert({
      facility_id: organisation.facilityId,
      booking_id: bookingId,
      amount: payment.amount,
      method: payment.method,
      reference: payment.reference,
      paid_on: payment.paidOn,
      payer_name: payment.payerName,
      covers: payment.covers,
    })
    .select("id")
    .single();
  const result = paymentResult(error);
  return result === "saved" && data ? { result, id: String(data.id) } : { result };
}

export async function cancelReceipt(id: string, reason: string): Promise<PaymentResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("payments")
    .update({ status: "cancelled", cancel_reason: reason })
    .eq("id", id)
    .select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return paymentResult(error);
}
