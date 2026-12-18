// The accounts part of the Supabase stand-in (see stand-in-services.mjs). It
// follows the same rules as the real database
// (supabase/migrations/*_accounts_foundations.sql): only accounts staff
// (super admins and staff with the accounts mark) read or record, only super
// admins change the settings, entries are never edited, only cancelled, and
// stay payments flow into the cash box or bank account. Bill payments are
// added by stand-in-bills.mjs.
import { randomUUID } from "node:crypto";
import { isAccountsStaff, isSuperAdmin, log, signedInEmail } from "./stand-in-auth.mjs";
import { payments } from "./stand-in-payments.mjs";

const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const eq = (q, name) => q.get(name)?.replace(/^eq\./, "");
const firstOfMonth = () => `${todayInIndia().slice(0, 7)}-01`;

export const accounts = [
  { id: randomUUID(), name: "Cash box", kind: "cash", last_digits: null, opening_balance: 5000, opening_date: firstOfMonth(), active: true },
  { id: randomUUID(), name: "Bank account (to be named)", kind: "bank", last_digits: null, opening_balance: 0, opening_date: firstOfMonth(), active: true },
];
export const settings = {
  approval_limit: 10000,
  stay_cash_account: accounts[0].id,
  stay_bank_account: accounts[1].id,
  closed_until: null,
};
export const categories = [
  ["Donations received", "in"],
  ["Grants", "in"],
  ["Bank interest", "in"],
  ["Other income", "in"],
  ["Food and groceries", "out"],
  ["Staff salaries", "out"],
  ["Other expenses", "out"],
].map(([name, direction]) => ({ id: randomUUID(), name, direction, active: true }));
const entries = [];
/** Other modules add lines here (bill payments, in stand-in-bills.mjs). */
export const extraLines = [];

const denied = (reply) => reply(403, { code: "42501", message: "row-level security" });
const refuse = (reply, hint, message) => reply(400, { code: "23514", hint, message });

/** Every line in and out of each account, like money_lines() in the database. */
export function lines() {
  const out = [];
  for (const e of entries.filter((x) => x.status === "recorded")) {
    const category = categories.find((c) => c.id === e.category_id)?.name ?? null;
    const base = {
      line_date: e.entry_date,
      source: "entry",
      source_id: e.id,
      line_id: e.id,
      description: e.description,
      party: e.party,
      category,
      recorded_at: e.created_at,
      details: { method: e.method, reference: e.reference, recorded_by: e.created_by },
    };
    if (e.kind === "income") out.push({ ...base, account_id: e.account_id, amount: e.amount });
    else {
      out.push({ ...base, account_id: e.account_id, amount: -e.amount });
      out.push({ ...base, account_id: e.to_account_id, amount: e.amount });
    }
  }
  for (const p of payments.filter((x) => x.status === "issued")) {
    out.push({
      account_id: p.method === "cash" ? settings.stay_cash_account : settings.stay_bank_account,
      line_date: p.paid_on,
      amount: p.amount,
      source: "stay_payment",
      source_id: p.id,
      line_id: p.id,
      details: { method: p.method, reference: p.reference ?? null, recorded_by: p.created_by ?? null },
      description: p.receipt_number,
      party: p.payer_name,
      category: null,
      recorded_at: new Date().toISOString(),
    });
  }
  for (const more of extraLines) out.push(...more());
  return out.filter((l) => {
    const account = accounts.find((a) => a.id === l.account_id);
    return account && l.line_date >= account.opening_date;
  });
}

export const balanceOn = (account, day) =>
  account.opening_balance + lines().filter((l) => l.account_id === account.id && l.line_date <= day).reduce((s, l) => s + l.amount, 0);

const tables = {
  "/rest/v1/money_accounts": accounts,
  "/rest/v1/money_categories": categories,
};

/** Handles a request about the accounts; returns false otherwise. */
export function handleAccounts({ method, url, body, headers }, reply) {
  const address = new URL(url, "http://localhost");
  const path = address.pathname;
  const known = path in tables || ["/rest/v1/accounts_settings", "/rest/v1/money_entries", "/rest/v1/rpc/cash_book", "/rest/v1/rpc/account_balances"].includes(path);
  if (!known) return false;
  const q = address.searchParams;
  const me = signedInEmail(headers);
  if (!me) return reply(401, { code: "42501", message: "permission denied" });
  const allowed = isAccountsStaff(me);
  const superAdmin = isSuperAdmin(me);

  if (path === "/rest/v1/rpc/account_balances") {
    if (!allowed) return reply(403, { code: "42501", message: "Only accounts staff can read balances" });
    const day = JSON.parse(body).p_on;
    return reply(200, accounts.map((a) => ({ account_id: a.id, balance: balanceOn(a, day) })));
  }
  if (path === "/rest/v1/rpc/cash_book") {
    if (!allowed) return reply(403, { code: "42501", message: "Only accounts staff can read the cash book" });
    const { p_account, p_from, p_to } = JSON.parse(body);
    const account = accounts.find((a) => a.id === p_account);
    if (!account) return reply(200, null);
    const opening = balanceOn(account, new Date(Date.parse(`${p_from}T00:00:00Z`) - 86400000).toISOString().slice(0, 10));
    let balance = opening;
    const rows = lines()
      .filter((l) => l.account_id === account.id && l.line_date >= p_from && l.line_date <= p_to)
      .sort((a, b) => a.line_date.localeCompare(b.line_date) || a.recorded_at.localeCompare(b.recorded_at))
      .map((l) => ({ ...l, balance: (balance += l.amount) }));
    return reply(200, { opening, lines: rows });
  }

  if (path in tables) {
    const list = tables[path];
    const table = path.slice("/rest/v1/".length);
    if (method === "GET") return reply(200, allowed ? list : []);
    if (method === "POST") {
      if (!superAdmin) return denied(reply);
      const { facility_id, ...row } = JSON.parse(body); // eslint-disable-line no-unused-vars
      if (list.some((x) => x.name === row.name && (x.direction ?? "") === (row.direction ?? ""))) {
        return reply(409, { code: "23505", message: "duplicate" });
      }
      const added = { id: randomUUID(), active: true, last_digits: null, ...row };
      list.push(added);
      log(me, "added", added, row, table);
      return reply(201);
    }
    if (method === "PATCH") {
      const row = list.find((x) => x.id === eq(q, "id"));
      if (!superAdmin || !row) return reply(200, []);
      const change = JSON.parse(body);
      const details = Object.fromEntries(Object.entries(change).map(([k, v]) => [k, { from: row[k], to: v }]));
      Object.assign(row, change);
      log(me, "changed", row, details, table);
      return reply(200, [{ id: row.id }]);
    }
  }

  if (path === "/rest/v1/accounts_settings") {
    if (method === "GET") return reply(200, allowed ? [settings] : []);
    if (method === "PATCH") {
      if (!superAdmin) return reply(200, []);
      Object.assign(settings, JSON.parse(body));
      return reply(200, [{ facility_id: "kagal" }]);
    }
  }

  if (path === "/rest/v1/money_entries") {
    if (method === "GET") {
      const id = eq(q, "id");
      return reply(200, allowed ? entries.filter((e) => !id || e.id === id) : []);
    }
    if (method === "POST") {
      if (!allowed) return denied(reply);
      const { facility_id, ...input } = JSON.parse(body); // eslint-disable-line no-unused-vars
      if (input.entry_date > todayInIndia()) return refuse(reply, "future", "The day cannot be in the future");
      if (settings.closed_until && input.entry_date <= settings.closed_until) return refuse(reply, "month_closed", "That month is closed");
      for (const id of [input.account_id, input.to_account_id].filter(Boolean)) {
        const account = accounts.find((a) => a.id === id);
        if (!account || !account.active || input.entry_date < account.opening_date) {
          return refuse(reply, "account", "That account is not in use on that day");
        }
      }
      if (input.kind === "income") {
        const category = categories.find((c) => c.id === input.category_id);
        if (!category || !category.active || category.direction !== "in") return refuse(reply, "category", "That category cannot be used here");
      }
      const entry = {
        id: randomUUID(),
        to_account_id: null,
        category_id: null,
        party: null,
        method: null,
        reference: null,
        ...input,
        status: "recorded",
        cancel_reason: null,
        created_by: me,
        created_at: new Date().toISOString(),
      };
      entries.push(entry);
      log(me, "added", entry, { kind: entry.kind, amount: entry.amount, entry_date: entry.entry_date }, "money_entries");
      return reply(201, { id: entry.id });
    }
    if (method === "PATCH") {
      const entry = entries.find((e) => e.id === eq(q, "id"));
      if (!allowed || !entry) return reply(200, []);
      if (entry.status !== "recorded") return refuse(reply, "entry_locked", "A cancelled entry cannot be changed");
      const change = JSON.parse(body);
      Object.assign(entry, { status: "cancelled", cancel_reason: change.cancel_reason });
      log(me, "changed", entry, { status: { from: "recorded", to: "cancelled" }, cancel_reason: { hidden: true } }, "money_entries");
      return reply(200, [{ id: entry.id }]);
    }
  }
  return false;
}
