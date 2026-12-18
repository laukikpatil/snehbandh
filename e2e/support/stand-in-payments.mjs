// The payments part of the Supabase stand-in (see stand-in-services.mjs). It
// follows the same rules as the real database
// (supabase/migrations/*_payments.sql): numbered receipts per financial
// year, never edited, cancelled only by super admins, staff only, and no
// payer details in the change log.
import { randomUUID } from "node:crypto";
import { activeStaff, isSuperAdmin, log, signedInEmail } from "./stand-in-auth.mjs";
import { bookings } from "./stand-in-bookings.mjs";
import { beds, rooms } from "./stand-in-rooms.mjs";

export const payments = [];
const counters = new Map();
const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const financialYear = (day) => {
  const [y, m] = day.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
};
const eq = (q, name) => q.get(name)?.replace(/^eq\./, "");
const shown = ({ facility_id, financial_year, created_at, ...rest }) => rest; // eslint-disable-line no-unused-vars
const hidden = ({ payer_name, reference, cancel_reason, covers, ...rest }) => rest; // eslint-disable-line no-unused-vars

/** Issues a numbered receipt for a booking (staff, or a paid Razorpay link). */
export function issueReceipt(input, booking, createdBy) {
  const bed = beds.find((b) => b.id === booking.bed_id);
  const issued_on = todayInIndia();
  const financial_year = financialYear(issued_on);
  const number = (counters.get(financial_year) ?? 0) + 1;
  counters.set(financial_year, number);
  const payment = {
    id: randomUUID(),
    ...input,
    stay_room: rooms.find((r) => r.id === bed?.room_id)?.label ?? null,
    stay_bed: bed?.label ?? null,
    stay_arrival: booking.arrival,
    stay_departure: booking.departure,
    issued_on,
    financial_year,
    receipt_number: `SB/${financial_year}/${String(number).padStart(4, "0")}`,
    status: "issued",
    cancel_reason: null,
    created_by: createdBy,
  };
  payments.push(payment);
  log(createdBy, "added", payment, hidden(payment), "payments");
  return payment;
}

/** Handles a staff request about payments; returns false otherwise. */
export function handlePayments({ method, url, body, headers }, reply) {
  const address = new URL(url, "http://localhost");
  if (address.pathname !== "/rest/v1/payments") return false;
  const q = address.searchParams;
  const me = signedInEmail(headers);
  if (!me) return false;
  const staff = activeStaff(me);

  if (method === "GET") {
    if (!staff) return reply(200, []);
    const id = eq(q, "id");
    const booking = eq(q, "booking_id");
    const from = q.get("issued_on")?.replace(/^gte\./, "");
    const newestFirst = q.get("order")?.includes("desc");
    const rows = payments
      .filter((p) => (!id || p.id === id) && (!booking || p.booking_id === booking) && (!from || p.issued_on >= from))
      .sort((a, b) => (newestFirst ? -1 : 1) * a.receipt_number.localeCompare(b.receipt_number))
      .map(shown);
    return reply(200, rows);
  }

  if (method === "POST") {
    if (!staff) return reply(403, { code: "42501", message: "row-level security" });
    const input = JSON.parse(body);
    const booking = bookings.find((b) => b.id === input.booking_id);
    if (!booking) return reply(409, { code: "23503", message: "Booking not found" });
    if (booking.status === "cancelled") {
      return reply(400, { code: "23514", hint: "booking_cancelled", message: "No payment for a cancelled booking" });
    }
    if (input.paid_on > todayInIndia() || !(input.amount >= 1 && input.amount <= 1_000_000)) {
      return reply(400, { code: "23514", message: "check constraint" });
    }
    if (input.method === "online") return reply(403, { code: "42501", message: "row-level security" });
    const payment = issueReceipt(input, booking, me);
    return reply(201, { id: payment.id });
  }

  if (method === "PATCH") {
    const payment = payments.find((p) => p.id === eq(q, "id"));
    if (!isSuperAdmin(me) || !payment) return reply(200, []);
    const change = JSON.parse(body);
    if (payment.status !== "issued" || change.status !== "cancelled") {
      return reply(400, { code: "23514", hint: "receipt_locked", message: "An issued receipt cannot be changed" });
    }
    payment.status = "cancelled";
    payment.cancel_reason = change.cancel_reason;
    log(me, "changed", payment, { status: { from: "issued", to: "cancelled" }, cancel_reason: { hidden: true } }, "payments");
    return reply(200, [{ id: payment.id }]);
  }
  return false;
}
