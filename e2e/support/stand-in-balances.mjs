// The balances part of the Supabase stand-in (see stand-in-services.mjs). It
// follows the same rules as the real database
// (supabase/migrations/*_accounts_balances.sql): accounts staff count the
// cash (a difference needs a note) and add bank statement lines, which are
// paired with recorded lines of the same amount; only super admins close a
// month; the hand-over is for accounts staff only.
import { randomUUID } from "node:crypto";
import { accounts, balanceOn, lines, settings } from "./stand-in-accounts.mjs";
import { isAccountsStaff, isSuperAdmin, log, signedInEmail } from "./stand-in-auth.mjs";

const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const eq = (q, name) => q.get(name)?.replace(/^eq\./, "");
const refuse = (reply, hint, message) => reply(400, { code: "23514", hint, message });

const counts = [];
const statement = [];

/** Whether a value passes filters like ["gte.2026-11-01", "lte.2026-11-30"]. */
const inRange = (filters, value) =>
  filters.every((f) => (f.startsWith("gte.") ? value >= f.slice(4) : f.startsWith("lte.") ? value <= f.slice(4) : true));
const sameAmount = (paise, rupees) => Math.abs(rupees * 100 - paise) < 100;
const daysApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const isPaired = (accountId, source, id) =>
  statement.some((s) => s.account_id === accountId && s.matched_source === source && s.matched_id === id);

function pairAll(accountId, me) {
  let paired = 0;
  for (const s of statement.filter((x) => x.account_id === accountId && !x.matched_id && !x.set_aside_reason)) {
    const found = lines()
      .filter(
        (l) =>
          l.account_id === accountId &&
          sameAmount(s.amount_paise, l.amount) &&
          daysApart(l.line_date, s.line_date) <= 4 &&
          !isPaired(accountId, l.source, l.line_id),
      )
      .sort((a, b) => daysApart(a.line_date, s.line_date) - daysApart(b.line_date, s.line_date))[0];
    if (found) {
      Object.assign(s, { matched_source: found.source, matched_id: found.line_id, matched_by: me });
      paired++;
    }
  }
  return paired;
}

const paths = [
  "/rest/v1/cash_counts",
  "/rest/v1/bank_statement_lines",
  "/rest/v1/rpc/add_statement_lines",
  "/rest/v1/rpc/pair_statement_lines",
  "/rest/v1/rpc/handover_lines",
];

/** Handles a request about balances (and closing the books); returns false otherwise. */
export function handleBalances({ method, url, body, headers }, reply) {
  const address = new URL(url, "http://localhost");
  const path = address.pathname;
  const closing = path === "/rest/v1/accounts_settings" && method === "PATCH" && "closed_until" in JSON.parse(body || "{}");
  if (!paths.includes(path) && !closing) return false;
  const q = address.searchParams;
  const me = signedInEmail(headers);
  if (!me) return reply(401, { code: "42501", message: "permission denied" });
  const allowed = isAccountsStaff(me);
  const today = todayInIndia();

  if (closing) {
    if (!isSuperAdmin(me)) return reply(200, []);
    const until = JSON.parse(body).closed_until;
    if (settings.closed_until && until < settings.closed_until) return refuse(reply, "close_backwards", "A closed month cannot be opened again");
    if (until >= `${today.slice(0, 7)}-01`) return refuse(reply, "close_too_soon", "A month can be closed only once it is over");
    log(me, "changed", { id: "settings" }, { closed_until: { from: settings.closed_until, to: until } }, "accounts_settings");
    settings.closed_until = until;
    return reply(200, [{ facility_id: "kagal" }]);
  }

  if (path === "/rest/v1/cash_counts") {
    if (method === "GET") {
      if (!allowed) return reply(200, []);
      return reply(200, [...counts].sort((a, b) => b.counted_on.localeCompare(a.counted_on) || b.created_at.localeCompare(a.created_at)));
    }
    if (method === "POST") {
      if (!allowed) return reply(403, { code: "42501", message: "row-level security" });
      const { facility_id, ...input } = JSON.parse(body); // eslint-disable-line no-unused-vars
      if (input.counted_on > today) return refuse(reply, "future", "The day cannot be in the future");
      const box = accounts.find((a) => a.id === input.account_id);
      if (!box || box.kind !== "cash" || !box.active || input.counted_on < box.opening_date) {
        return refuse(reply, "account", "That cash box is not in use on that day");
      }
      const book = balanceOn(box, input.counted_on);
      if (input.counted !== book && !input.note) return refuse(reply, "count_note", "Say why the cash differs from the book");
      const count = {
        id: randomUUID(),
        ...input,
        book_balance: book,
        difference: input.counted - book,
        created_by: me,
        created_at: new Date().toISOString(),
      };
      counts.push(count);
      log(me, "added", count, { counted: count.counted, note: { hidden: true } }, "cash_counts");
      return reply(201);
    }
  }

  if (path === "/rest/v1/bank_statement_lines") {
    if (method === "GET") {
      if (!allowed) return reply(200, []);
      const account = eq(q, "account_id");
      const unpairedOnly = q.get("matched_id") === "is.null";
      return reply(
        200,
        statement.filter(
          (s) =>
            (!account || s.account_id === account) &&
            inRange(q.getAll("line_date"), s.line_date) &&
            (!unpairedOnly || (!s.matched_id && !s.set_aside_reason)),
        ),
      );
    }
    if (method === "PATCH") {
      const line = statement.find((s) => s.id === eq(q, "id"));
      if (!allowed || !line) return reply(200, []);
      const change = JSON.parse(body);
      if (change.matched_id) {
        const found = lines().find(
          (l) =>
            l.account_id === line.account_id &&
            l.source === change.matched_source &&
            l.line_id === change.matched_id &&
            sameAmount(line.amount_paise, l.amount),
        );
        if (!found) return refuse(reply, "match_amount", "That line is not in this account with this amount");
        if (isPaired(line.account_id, change.matched_source, change.matched_id)) {
          return reply(409, { code: "23505", message: "duplicate key" });
        }
      }
      Object.assign(line, change);
      log(me, "changed", line, { matched_source: { from: null, to: line.matched_source } }, "bank_statement_lines");
      return reply(200, [{ id: line.id }]);
    }
  }

  if (!allowed) return reply(403, { code: "42501", message: "Only accounts staff can do this" });
  const input = JSON.parse(body || "{}");

  if (path === "/rest/v1/rpc/add_statement_lines") {
    const account = accounts.find((a) => a.id === input.p_account);
    if (!account || account.kind !== "bank") return refuse(reply, "account", "That is not a bank account");
    if (input.p_lines.some((l) => l.date > today)) return refuse(reply, "future", "The day cannot be in the future");
    let added = 0;
    for (const l of input.p_lines) {
      const twin = statement.some(
        (s) =>
          s.account_id === account.id &&
          s.line_date === l.date &&
          s.amount_paise === l.amount_paise &&
          s.description === l.description &&
          (s.reference ?? "") === (l.reference ?? "") &&
          (s.balance_paise ?? -1) === (l.balance_paise ?? -1),
      );
      if (twin) continue;
      statement.push({
        id: randomUUID(),
        account_id: account.id,
        line_date: l.date,
        amount_paise: l.amount_paise,
        description: l.description,
        reference: l.reference,
        balance_paise: l.balance_paise,
        matched_source: null,
        matched_id: null,
        set_aside_reason: null,
      });
      added++;
    }
    return reply(200, { added, skipped: input.p_lines.length - added, paired: pairAll(account.id, me) });
  }

  if (path === "/rest/v1/rpc/pair_statement_lines") return reply(200, pairAll(input.p_account, me));

  if (path === "/rest/v1/rpc/handover_lines") {
    const rows = lines()
      .filter((l) => l.line_date >= input.p_from && l.line_date <= input.p_to)
      .sort((a, b) => a.line_date.localeCompare(b.line_date) || a.recorded_at.localeCompare(b.recorded_at))
      .map((l) => ({
        line_date: l.line_date,
        account: accounts.find((a) => a.id === l.account_id)?.name ?? "",
        source: l.source,
        amount: l.amount,
        category: l.category,
        party: l.party,
        description: l.description,
        method: l.details?.method ?? null,
        reference: l.details?.reference ?? null,
        bill_number: l.details?.bill_number ?? null,
        gst_amount: l.details?.gst_amount ?? null,
        vendor_gstin: l.details?.vendor_gstin ?? null,
        photo_path: l.details?.photo_path ?? null,
        recorded_by: l.details?.recorded_by ?? null,
      }));
    return reply(200, rows);
  }
  return false;
}
