// The inbox part of the Supabase stand-in (see stand-in-services.mjs). Staff
// read the enquiries, visit requests and volunteer sign-ups the website saved, change their
// status and add notes, following the same rules as the real database
// (supabase/migrations/*_inbox.sql).
import { randomUUID } from "node:crypto";
import { activeStaff, log, signedInEmail } from "./stand-in-auth.mjs";

const notes = [];
const tables = { enquiries: "enquiry_id", visit_requests: "visit_request_id", volunteers: "volunteer_id" };
const denied = { code: "42501", message: "permission denied" };
const hidden = {
  enquiries: ["name", "phone", "preferred_dates", "message", "consent_text", "decline_reason"],
  visit_requests: ["name", "phone", "consent_text"],
  volunteers: ["name", "phone", "email", "availability", "message", "consent_text"],
};

/** A saved row as the database would return it to staff. */
const asRow = (record) => ({
  id: record.id,
  created_at: record.createdAt,
  status: "new",
  decline_reason: null,
  preferred_dates: null,
  message: null,
  email: null,
  ...record.row,
  ...record.changes,
});

/**
 * Handles a staff request about the inbox; returns false otherwise.
 * `records` are the rows the website saved; `send` replies with headers.
 */
export function handleInbox({ method, url, body, headers }, reply, send, records) {
  const address = new URL(url, "http://localhost");
  const table = address.pathname.slice("/rest/v1/".length);
  const q = address.searchParams;
  const me = signedInEmail(headers);
  if (!me) return false; // the website's own server, handled elsewhere
  const staff = activeStaff(me);

  if (table in tables && (method === "GET" || method === "HEAD")) {
    let rows = staff ? records.filter((r) => r.kind === "row" && r.table === table).map(asRow) : [];
    const id = q.get("id")?.replace(/^eq\./, "");
    if (id) rows = rows.filter((r) => r.id === id);
    const status = q.get("status");
    if (status?.startsWith("eq.")) rows = rows.filter((r) => r.status === status.slice(3));
    if (status?.startsWith("in.(")) {
      const allowed = status.slice(4, -1).split(",");
      rows = rows.filter((r) => allowed.includes(r.status));
    }
    rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
    if (method === "HEAD") return send(200, { "Content-Range": `*/${rows.length}` });
    return reply(200, rows);
  }

  if (table in tables && method === "PATCH") {
    const id = q.get("id")?.replace(/^eq\./, "");
    const record = records.find((r) => r.kind === "row" && r.table === table && r.id === id);
    if (!staff || !record) return reply(200, []);
    const change = JSON.parse(body);
    const allowed = table === "enquiries" ? ["status", "decline_reason"] : ["status"];
    if (Object.keys(change).some((key) => !allowed.includes(key))) return reply(403, denied);
    const before = asRow(record);
    if (table === "enquiries" && (change.status ?? before.status) !== "declined") change.decline_reason = null;
    record.changes = { ...record.changes, ...change };
    const after = asRow(record);
    const details = Object.fromEntries(
      Object.keys(change)
        .filter((key) => before[key] !== after[key])
        .map((key) => [key, hidden[table].includes(key) ? { hidden: true } : { from: before[key], to: after[key] }]),
    );
    if (Object.keys(details).length) log(me, "changed", { id }, details, table);
    return reply(200, [{ id }]);
  }

  if (table === "inbox_notes") {
    if (method === "GET") {
      const [column, value] = [...q.entries()].find(([key]) => key.endsWith("_id")) ?? [];
      const rows = staff ? notes.filter((n) => n[column] === value?.replace(/^eq\./, "")) : [];
      return reply(200, rows);
    }
    if (method === "POST") {
      if (!staff) return reply(403, { code: "42501", message: "row-level security" });
      const input = JSON.parse(body);
      notes.push({ id: randomUUID(), created_at: new Date().toISOString(), written_by: me, enquiry_id: null, visit_request_id: null, volunteer_id: null, ...input });
      return reply(201);
    }
  }
  return false;
}
