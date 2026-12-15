// The payment links part of the stand-in (see stand-in-services.mjs): the
// payment_links table and Razorpay's two functions, following the real
// database (supabase/migrations/*_payment_links.sql), plus a small stand-in
// for Razorpay's own API (create and cancel a link).
// GET /razorpay/test/links lets tests see the links "at Razorpay".
import { randomUUID } from "node:crypto";
import { activeStaff, log, signedInEmail } from "./stand-in-auth.mjs";
import { bookings } from "./stand-in-bookings.mjs";
import { issueReceipt } from "./stand-in-payments.mjs";

const links = [];
const atRazorpay = [];
const RAZORPAY_AUTH = `Basic ${Buffer.from("rzp_test_standin:test-key-secret").toString("base64")}`;
const eq = (q, name) => q.get(name)?.replace(/^eq\./, "");
const shown = ({ facility_id, razorpay_id, created_by, ...rest }) => rest; // eslint-disable-line no-unused-vars

function razorpay({ method, url, body, headers }, reply) {
  if (headers.authorization !== RAZORPAY_AUTH) return reply(401, { error: { code: "BAD_REQUEST_ERROR" } });
  if (method === "POST" && url === "/razorpay/v1/payment_links") {
    const input = JSON.parse(body);
    if (input.description?.includes("Razorpay Down")) return reply(502, { error: { code: "SERVER_ERROR" } });
    const id = `plink_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const link = { id, short_url: `https://rzp.io/i/${id.slice(6, 13)}`, status: "created", ...input };
    atRazorpay.push(link);
    return reply(200, link);
  }
  const cancel = url.match(/^\/razorpay\/v1\/payment_links\/(plink_[A-Za-z0-9]+)\/cancel$/);
  if (method === "POST" && cancel) {
    const link = atRazorpay.find((l) => l.id === cancel[1]);
    if (!link || link.status !== "created") return reply(400, { error: { code: "BAD_REQUEST_ERROR" } });
    link.status = "cancelled";
    return reply(200, link);
  }
  return reply(404, {});
}

function serverFunction(name, input, reply) {
  const link = links.find((l) => l.id === input.p_link_id);
  if (!link || link.razorpay_id !== input.p_razorpay_id) {
    return reply(400, { code: "23503", hint: "unknown_link", message: "Unknown payment link" });
  }
  if (name === "record_payment_link_closed") {
    if (link.status !== "created") return reply(200, "unchanged");
    link.status = input.p_status;
    log("razorpay", "changed", link, { status: { from: "created", to: input.p_status } }, "payment_links");
    return reply(200, "recorded");
  }
  if (link.status === "paid" || link.status === "needs_attention") return reply(200, "already_recorded");
  if (input.p_amount_paise !== link.amount * 100) {
    return reply(400, { code: "23514", hint: "amount_mismatch", message: "Paid amount does not match" });
  }
  if (!["created", "cancelled"].includes(link.status)) {
    return reply(400, { code: "23514", hint: "link_not_open", message: "Payment link is not open" });
  }
  const booking = bookings.find((b) => b.id === link.booking_id);
  const from = link.status;
  link.paid_reference = input.p_payment_reference;
  if (booking.status === "cancelled" || link.status !== "created") {
    link.status = "needs_attention";
  } else {
    const payment = issueReceipt(
      {
        booking_id: link.booking_id,
        amount: link.amount,
        method: "online",
        reference: input.p_payment_reference,
        paid_on: payment_today(),
        payer_name: booking.guest_name,
        covers: link.covers,
      },
      booking,
      "razorpay",
    );
    link.status = "paid";
    link.payment_id = payment.id;
  }
  log("razorpay", "changed", link, { status: { from, to: link.status } }, "payment_links");
  return reply(200, link.status === "paid" ? "recorded" : "needs_attention");
}

const payment_today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** Handles a request about payment links or Razorpay; returns false otherwise. */
export function handleLinks(req, reply) {
  const { method, url, body, headers } = req;
  if (method === "GET" && url === "/razorpay/test/links") {
    return reply(200, atRazorpay.map((l) => ({ id: l.id, reference_id: l.reference_id, amount: l.amount, status: l.status, notify: l.notify, customer: l.customer })));
  }
  if (url.startsWith("/razorpay/")) return razorpay(req, reply);

  const address = new URL(url, "http://localhost");
  const fn = address.pathname.match(/^\/rest\/v1\/rpc\/(record_payment_link_paid|record_payment_link_closed)$/);
  if (fn && method === "POST") {
    // Only the website's server, with its secret key and nobody signed in.
    if (headers.apikey !== "test-secret-key" || headers.authorization) {
      return reply(403, { code: "42501", message: "permission denied" });
    }
    return serverFunction(fn[1], JSON.parse(body), reply);
  }
  if (address.pathname !== "/rest/v1/payment_links") return false;
  const q = address.searchParams;
  const me = signedInEmail(headers);
  if (!me) return false;
  const staff = activeStaff(me);

  if (method === "GET") {
    if (!staff) return reply(200, []);
    const id = eq(q, "id");
    const booking = eq(q, "booking_id");
    const status = eq(q, "status");
    const notStatus = q.get("status")?.startsWith("neq.") ? q.get("status").slice(4) : null;
    const rows = links
      .filter(
        (l) =>
          (!id || l.id === id) &&
          (!booking || l.booking_id === booking) &&
          (!status || status.startsWith("neq.") || l.status === status) &&
          (!notStatus || l.status !== notStatus),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((l) => (id ? { razorpay_id: l.razorpay_id, status: l.status } : shown(l)));
    return reply(200, rows);
  }

  if (method === "POST") {
    if (!staff) return reply(403, { code: "42501", message: "row-level security" });
    const input = JSON.parse(body);
    const booking = bookings.find((b) => b.id === input.booking_id);
    if (!booking) return reply(409, { code: "23503", message: "Booking not found" });
    if (booking.status === "cancelled") {
      return reply(400, { code: "23514", hint: "booking_cancelled", message: "No payment link for a cancelled booking" });
    }
    const link = {
      id: randomUUID(),
      booking_id: booking.id,
      amount: input.amount,
      covers: input.covers ?? null,
      status: "creating",
      razorpay_id: null,
      short_url: null,
      payment_id: null,
      paid_reference: null,
      created_by: me,
      created_at: new Date().toISOString(),
    };
    links.push(link);
    log(me, "added", link, { amount: link.amount, status: "creating" }, "payment_links");
    return reply(201, { id: link.id });
  }

  if (method === "PATCH") {
    const link = links.find((l) => l.id === eq(q, "id"));
    if (!staff || !link) return reply(200, []);
    const change = JSON.parse(body);
    const allowed =
      (link.status === "creating" && ["created", "failed"].includes(change.status)) ||
      (link.status === "created" && change.status === "cancelled");
    if (!allowed) return reply(400, { code: "23514", hint: "link_locked", message: "This payment link can no longer be changed" });
    const from = link.status;
    Object.assign(link, change);
    log(me, "changed", link, { status: { from, to: link.status } }, "payment_links");
    return reply(204);
  }
  return false;
}
