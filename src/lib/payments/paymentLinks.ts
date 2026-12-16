import "server-only";
import { z } from "zod";
import { createStaffClient } from "@/lib/supabase/server";
import { cancelRazorpayLink, createRazorpayLink } from "./razorpay";

// Payment links as the signed-in staff member sees and makes them. The link
// is saved first, then created at Razorpay with our id as its reference, so
// Razorpay's later message always finds it.

export const linkStatuses = ["creating", "created", "failed", "paid", "cancelled", "expired", "needs_attention"] as const;

const linkSchema = z.object({
  id: z.string(),
  booking_id: z.string(),
  amount: z.number(),
  covers: z.string().nullable(),
  status: z.enum(linkStatuses),
  short_url: z.string().nullable(),
  payment_id: z.string().nullable(),
  paid_reference: z.string().nullable(),
  created_at: z.string(),
});

export type PaymentLink = z.infer<typeof linkSchema>;
export type LinkResult = "saved" | "bookingCancelled" | "razorpayRefused" | "notAllowed" | "failed";

const columns = "id, booking_id, amount, covers, status, short_url, payment_id, paid_reference, created_at";
const isId = (id: string) => z.uuid().safeParse(id).success;

/**
 * A link still "being made" after this long was never finished (the server
 * stopped part-way), so it was never sent to anyone and is not shown.
 */
export const unfinishedAfterMs = 10 * 60 * 1000;

export function stillShown(link: Pick<PaymentLink, "status" | "created_at">, now: Date): boolean {
  if (link.status === "failed") return false;
  if (link.status !== "creating") return true;
  return now.getTime() - new Date(link.created_at).getTime() < unfinishedAfterMs;
}

export async function listLinksForBooking(bookingId: string, now: Date): Promise<PaymentLink[]> {
  if (!isId(bookingId)) return [];
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("payment_links")
    .select(columns)
    .eq("booking_id", bookingId)
    .neq("status", "failed")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not read payment links (${error.code})`);
  return z.array(linkSchema).parse(data).filter((link) => stillShown(link, now));
}

/** Bookings with a link paid after the booking was cancelled, for staff to sort out. */
export async function bookingsWithLinksNeedingAttention(): Promise<string[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("payment_links").select("booking_id").eq("status", "needs_attention");
  if (error) throw new Error(`Could not read payment links (${error.code})`);
  return [...new Set(z.array(z.object({ booking_id: z.string() })).parse(data).map((row) => row.booking_id))];
}

export async function createPaymentLink(
  booking: { id: string; guest_name: string; guest_phone: string | null },
  amount: number,
  covers: string | null,
  description: string,
): Promise<LinkResult> {
  if (!isId(booking.id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("payment_links")
    .insert({ booking_id: booking.id, amount, covers })
    .select("id")
    .single();
  if (error || !data) {
    if (error?.hint === "booking_cancelled") return "bookingCancelled";
    return error?.code === "42501" ? "notAllowed" : "failed";
  }
  const id = String(data.id);
  const made = await createRazorpayLink({
    referenceId: id,
    amount,
    description,
    customer: { name: booking.guest_name, contact: booking.guest_phone },
  });
  if (!made.ok) {
    await supabase.from("payment_links").update({ status: "failed" }).eq("id", id);
    return "razorpayRefused";
  }
  const saved = await supabase
    .from("payment_links")
    .update({ status: "created", razorpay_id: made.razorpayId, short_url: made.shortUrl })
    .eq("id", id);
  if (!saved.error) return "saved";
  // Razorpay made the link but it could not be saved here, so staff never see
  // it to send. Cancel it at Razorpay so nobody can pay it, and mark it as
  // not made; staff are asked to try again.
  await cancelRazorpayLink(made.razorpayId);
  await supabase.from("payment_links").update({ status: "failed" }).eq("id", id);
  return "failed";
}

export async function cancelPaymentLink(id: string): Promise<LinkResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data } = await supabase.from("payment_links").select("razorpay_id, status").eq("id", id).maybeSingle();
  if (!data || data.status !== "created" || typeof data.razorpay_id !== "string") return "notAllowed";
  if (!(await cancelRazorpayLink(data.razorpay_id))) return "razorpayRefused";
  const { error } = await supabase.from("payment_links").update({ status: "cancelled" }).eq("id", id);
  return error ? "failed" : "saved";
}
