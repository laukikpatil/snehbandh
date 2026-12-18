// The bills part of the Supabase stand-in (see stand-in-services.mjs). It
// follows the same rules as the real database
// (supabase/migrations/*_accounts_bills.sql): accounts staff record bills and
// payments; payments above the approval limit wait for a super admin who did
// not record them; any staff member sends a bill photo to the accounts inbox
// and sees only what they sent; bill photos are private to accounts staff.
import { randomUUID } from "node:crypto";
import { accounts, categories, extraLines, settings } from "./stand-in-accounts.mjs";
import { activeStaff, isAccountsStaff, isSuperAdmin, log, signedInEmail } from "./stand-in-auth.mjs";

const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const eq = (q, name) => q.get(name)?.replace(/^eq\./, "");
const bills = [];
const payments = [];
const submissions = [];
const files = new Map();

const refuse = (reply, hint, message, code = "23514") => reply(400, { code, hint, message });
const denied = (reply, message = "row-level security") => reply(403, { code: "42501", message });

extraLines.push(() =>
  payments
    .filter((p) => p.status === "paid")
    .map((p) => {
      const bill = bills.find((b) => b.id === p.bill_id);
      return {
        account_id: p.account_id,
        line_date: p.paid_on,
        amount: -p.amount,
        source: "bill_payment",
        source_id: p.bill_id,
        line_id: p.id,
        details: {
          method: p.method,
          reference: p.reference,
          recorded_by: p.created_by,
          bill_number: bill.bill_number ?? null,
          gst_amount: bill.gst_amount ?? null,
          vendor_gstin: bill.vendor_gstin ?? null,
          photo_path: bill.photo_path ?? null,
        },
        description: bill.description,
        party: bill.vendor,
        category: categories.find((c) => c.id === bill.category_id)?.name ?? null,
        recorded_at: p.created_at,
      };
    }),
);

const withPayments = (b) => ({ ...b, bill_payments: payments.filter((p) => p.bill_id === b.id) });
const counted = (billId) =>
  payments.filter((p) => p.bill_id === billId && (p.status === "paid" || p.status === "waiting_approval")).reduce((s, p) => s + p.amount, 0);

/** Adds a payment, following bill_payment_rules(); returns an error reply or the payment. */
function addPayment(me, input, reply) {
  const bill = bills.find((b) => b.id === input.bill_id);
  if (!bill) return denied(reply);
  if (bill.status !== "open") return refuse(reply, "bill_cancelled", "This bill was cancelled");
  if (input.paid_on > todayInIndia()) return refuse(reply, "future", "The day cannot be in the future");
  const account = accounts.find((a) => a.id === input.account_id);
  if (!account || !account.active || input.paid_on < account.opening_date) return refuse(reply, "account", "Account not in use");
  if (counted(bill.id) + input.amount > bill.amount) return refuse(reply, "overpaid", "More than is left to pay");
  const payment = {
    id: randomUUID(),
    reference: null,
    ...input,
    status: input.amount > settings.approval_limit ? "waiting_approval" : "paid",
    reason: null,
    decided_by: null,
    created_by: me,
    created_at: new Date().toISOString(),
  };
  payments.push(payment);
  log(me, "added", payment, { amount: payment.amount, status: payment.status, reference: { hidden: true } }, "bill_payments");
  return payment;
}

/** Handles a request about bills; returns false otherwise. */
export function handleBills({ method, url, body, raw, headers }, reply, send) {
  const address = new URL(url, "http://localhost");
  const path = address.pathname;
  const q = address.searchParams;
  const file = path.match(/^\/storage\/v1\/object\/bills\/([\w.-]+)$/);
  const known =
    file || ["/rest/v1/bills", "/rest/v1/bill_payments", "/rest/v1/bill_submissions", "/rest/v1/rpc/record_bill"].includes(path);
  if (!known) return false;
  const me = signedInEmail(headers);
  if (!me) return reply(401, { code: "42501", message: "permission denied" });
  const allowed = isAccountsStaff(me);

  if (file) {
    const name = file[1];
    if (method === "POST") {
      if (!activeStaff(me)) return reply(403, { statusCode: "403", message: "new row violates row-level security policy" });
      if (files.has(name)) return reply(409, { message: "The resource already exists" });
      files.set(name, raw);
      return reply(200, { Key: `bills/${name}` });
    }
    if (method === "GET") {
      const bytes = files.get(name);
      if (!allowed || !bytes) return reply(400, { statusCode: "404", message: "Object not found" });
      return send(200, { "Content-Type": "image/jpeg" }, bytes);
    }
  }

  if (path === "/rest/v1/rpc/record_bill") {
    if (!allowed) return denied(reply);
    const p = JSON.parse(body);
    if (p.p_bill_date > todayInIndia()) return refuse(reply, "future", "The day cannot be in the future");
    const category = categories.find((c) => c.id === p.p_category);
    if (!category || !category.active || category.direction !== "out") return refuse(reply, "category", "That category cannot be used here");
    let photo = p.p_photo_path;
    const submission = p.p_submission ? submissions.find((s) => s.id === p.p_submission) : null;
    if (p.p_submission) {
      if (!submission || submission.status !== "new") return refuse(reply, "submission_closed", "Already dealt with");
      photo = submission.photo_path;
    }
    if (p.p_paid_on) {
      const account = accounts.find((a) => a.id === p.p_account);
      if (p.p_paid_on > todayInIndia()) return refuse(reply, "future", "The day cannot be in the future");
      if (!account || !account.active || p.p_paid_on < account.opening_date) return refuse(reply, "account", "Account not in use");
    }
    const bill = {
      id: randomUUID(),
      vendor: p.p_vendor,
      bill_number: p.p_bill_number,
      bill_date: p.p_bill_date,
      due_date: p.p_due_date,
      category_id: p.p_category,
      description: p.p_description,
      amount: p.p_amount,
      gst_amount: p.p_gst_amount,
      vendor_gstin: p.p_vendor_gstin,
      photo_path: photo,
      status: "open",
      cancel_reason: null,
      created_by: me,
    };
    bills.push(bill);
    log(me, "added", bill, { amount: bill.amount, bill_date: bill.bill_date, vendor: { hidden: true } }, "bills");
    if (submission) Object.assign(submission, { status: "recorded", bill_id: bill.id });
    let status = null;
    if (p.p_paid_on) {
      const payment = addPayment(me, { bill_id: bill.id, paid_on: p.p_paid_on, account_id: p.p_account, amount: bill.amount, method: p.p_method, reference: p.p_reference }, reply);
      status = payment.status;
    }
    return reply(200, { bill_id: bill.id, payment_status: status });
  }

  if (path === "/rest/v1/bills") {
    if (method === "GET") {
      if (!allowed) return reply(200, []);
      const id = eq(q, "id");
      const number = q.get("bill_number")?.replace(/^ilike\./, "").toLowerCase();
      const amount = eq(q, "amount");
      const found = bills.filter(
        (b) =>
          (!id || b.id === id) &&
          (!number || (b.status === "open" && (b.bill_number ?? "").toLowerCase() === number && String(b.amount) === amount)),
      );
      return reply(200, found.sort((a, b) => b.bill_date.localeCompare(a.bill_date)).map(withPayments));
    }
    if (method === "PATCH") {
      const bill = bills.find((b) => b.id === eq(q, "id"));
      if (!allowed || !bill) return reply(200, []);
      if (bill.status !== "open") return refuse(reply, "bill_locked", "A cancelled bill cannot be changed");
      if (payments.some((p) => p.bill_id === bill.id && (p.status === "paid" || p.status === "waiting_approval"))) {
        return refuse(reply, "bill_has_payments", "Cancel the payments first");
      }
      Object.assign(bill, JSON.parse(body));
      log(me, "changed", bill, { status: { from: "open", to: "cancelled" }, cancel_reason: { hidden: true } }, "bills");
      return reply(200, [{ id: bill.id }]);
    }
  }

  if (path === "/rest/v1/bill_payments") {
    if (method === "GET") {
      if (!allowed) return reply(200, []);
      const status = eq(q, "status");
      const rows = payments
        .filter((p) => !status || p.status === status)
        .map((p) => {
          const bill = bills.find((b) => b.id === p.bill_id);
          return { ...p, bills: { vendor: bill.vendor, description: bill.description } };
        });
      return reply(200, rows);
    }
    if (method === "POST") {
      if (!allowed) return denied(reply);
      const { facility_id, ...input } = JSON.parse(body); // eslint-disable-line no-unused-vars
      const payment = addPayment(me, input, reply);
      return payment?.id ? reply(201, { id: payment.id, status: payment.status }) : undefined;
    }
    if (method === "PATCH") {
      const payment = payments.find((p) => p.id === eq(q, "id"));
      if (!allowed || !payment) return reply(200, []);
      const change = JSON.parse(body);
      const from = payment.status;
      if (from === "waiting_approval" && (change.status === "paid" || change.status === "rejected")) {
        if (!isSuperAdmin(me)) return denied(reply, "Only a super admin can approve a payment");
        if (payment.created_by === me) return refuse(reply, "own_payment", "Another super admin must approve it", "42501");
        Object.assign(payment, change, { decided_by: me });
      } else if (from === "paid" && change.status === "cancelled") {
        Object.assign(payment, change);
      } else {
        return refuse(reply, "payment_locked", "This payment cannot be changed");
      }
      log(me, "changed", payment, { status: { from, to: payment.status }, reason: { hidden: true } }, "bill_payments");
      return reply(200, [{ id: payment.id }]);
    }
  }

  if (path === "/rest/v1/bill_submissions") {
    if (method === "GET") {
      const id = eq(q, "id");
      const status = eq(q, "status");
      const by = eq(q, "submitted_by");
      const rows = submissions
        .filter((s) => (allowed || s.submitted_by === me) && (!id || s.id === id) && (!status || s.status === status) && (!by || s.submitted_by === by))
        .sort((a, b) => (by ? b.created_at.localeCompare(a.created_at) : a.created_at.localeCompare(b.created_at)));
      return reply(200, rows);
    }
    if (method === "POST") {
      if (!activeStaff(me)) return denied(reply);
      const { facility_id, ...input } = JSON.parse(body); // eslint-disable-line no-unused-vars
      const sent = {
        id: randomUUID(),
        amount: null,
        ...input,
        status: "new",
        bill_id: null,
        close_reason: null,
        submitted_by: me,
        created_at: new Date().toISOString(),
      };
      submissions.push(sent);
      log(me, "added", sent, { note: { hidden: true } }, "bill_submissions");
      return reply(201);
    }
    if (method === "PATCH") {
      const sent = submissions.find((s) => s.id === eq(q, "id"));
      if (!allowed || !sent) return reply(200, []);
      if (sent.status !== "new") return refuse(reply, "submission_closed", "Already dealt with");
      Object.assign(sent, JSON.parse(body));
      log(me, "changed", sent, { status: { from: "new", to: sent.status }, close_reason: { hidden: true } }, "bill_submissions");
      return reply(200, [{ id: sent.id }]);
    }
  }
  return false;
}
