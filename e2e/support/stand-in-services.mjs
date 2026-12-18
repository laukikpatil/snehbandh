// A stand-in for Supabase and Resend, used only by the browser tests so they
// never touch the real database or send real email.
//
// - POST /rest/v1/<table>  saves a row (like Supabase)   -> 201 [{ id }]
// - PATCH /rest/v1/<table> marks a row as emailed         -> 204
// - POST /emails           "sends" an email (like Resend) -> 200 { id }
// - GET /records           everything received, for tests to check
// - /auth/v1/..., /rest/v1/staff, /rest/v1/change_log: sign-in and the
//   staff list (see stand-in-auth.mjs)
// - /rest/v1/room_types, rooms, rpc/save_room: rooms (stand-in-rooms.mjs)
// - /rest/v1/rpc/monthly_report: reports for super admins (stand-in-reports.mjs)
// - /rest/v1/money_*, accounts_settings, rpc/cash_book, rpc/account_balances: the accounts (stand-in-accounts.mjs)
// - /rest/v1/bills, bill_payments, bill_submissions, rpc/record_bill, the bills bucket: bills (stand-in-bills.mjs)
// - /rest/v1/employees, salaries, staff_advances: salaries (stand-in-salaries.mjs)
// - /rest/v1/cash_counts, bank_statement_lines, closing the books, rpc/handover_lines: balances (stand-in-balances.mjs)
// - staff reading and handling enquiries, visits and notes (stand-in-inbox.mjs)
// - bookings, check-in and check-out, free beds (stand-in-bookings.mjs)
// - payments and receipts (stand-in-payments.mjs)
// - website text, questions, team, photos and photo files (stand-in-content.mjs)
// A request mentioning "Service Down" is refused, to test the failure screen.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { handleAccounts } from "./stand-in-accounts.mjs";
import { handleAuth } from "./stand-in-auth.mjs";
import { handleBalances } from "./stand-in-balances.mjs";
import { handleBills } from "./stand-in-bills.mjs";
import { handleBookings } from "./stand-in-bookings.mjs";
import { handleContent } from "./stand-in-content.mjs";
import { handleInbox } from "./stand-in-inbox.mjs";
import { handleLinks } from "./stand-in-links.mjs";
import { handlePayments } from "./stand-in-payments.mjs";
import { handleHealthNotes } from "./stand-in-health.mjs";
import { handleResidents } from "./stand-in-residents.mjs";
import { handleReports } from "./stand-in-reports.mjs";
import { handleRights } from "./stand-in-rights.mjs";
import { handleRooms } from "./stand-in-rooms.mjs";
import { handleSalaries } from "./stand-in-salaries.mjs";

const port = Number(process.env.PORT ?? 3199);
const records = [];

createServer((request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    const raw = Buffer.concat(chunks);
    const body = raw.toString("utf8");
    const reply = (status, data) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(data === undefined ? undefined : JSON.stringify(data));
    };
    const redirect = (location) => {
      response.writeHead(302, { Location: location });
      response.end();
    };
    const html = (page) => {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(page);
    };
    const { method, url = "" } = request;
    if (method === "GET" && url === "/health") return reply(200, { ok: true });
    const req = { method, url, body, raw, headers: request.headers };
    if (handleAuth(req, reply, redirect, html) !== false) return;
    if (handleRooms(req, reply) !== false) return;
    const send = (status, headers, data) => {
      response.writeHead(status, headers);
      response.end(data);
    };
    if (handleInbox(req, reply, send, records) !== false) return;
    if (handleBookings(req, reply) !== false) return;
    if (handlePayments(req, reply) !== false) return;
    if (handleLinks(req, reply) !== false) return;
    if (handleResidents(req, reply) !== false) return;
    if (handleHealthNotes(req, reply) !== false) return;
    if (handleRights(req, reply) !== false) return;
    if (handleReports(req, reply) !== false) return;
    if (handleBills(req, reply, send) !== false) return;
    if (handleSalaries(req, reply) !== false) return;
    if (handleBalances(req, reply) !== false) return;
    if (handleAccounts(req, reply) !== false) return;
    if (handleContent(req, reply, send) !== false) return;
    if (method === "GET" && url === "/records") return reply(200, records);
    if (body.includes("Service Down")) return reply(503, { message: "unavailable" });

    if (method === "POST" && url.startsWith("/rest/v1/")) {
      const table = url.slice("/rest/v1/".length).split("?")[0];
      const id = randomUUID();
      const createdAt = new Date().toISOString();
      records.push({ kind: "row", table, id, createdAt, apikey: request.headers.apikey, row: JSON.parse(body) });
      return reply(201, [{ id }]);
    }
    if (method === "PATCH" && url.startsWith("/rest/v1/")) {
      const id = url.split("id=eq.")[1];
      const saved = records.find((record) => record.id === id);
      if (saved) saved.alertSent = true;
      return reply(204);
    }
    if (method === "POST" && url === "/emails") {
      records.push({ kind: "email", email: JSON.parse(body) });
      return reply(200, { id: randomUUID() });
    }
    return reply(404, { message: "not found" });
  });
}).listen(port);
