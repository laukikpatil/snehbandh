// The sign-in half of the Supabase stand-in (see stand-in-services.mjs).
// It imitates Supabase Auth with Google: an account chooser page, the
// one-time code swapped for a sign-in, and checking a sign-in. It also keeps
// the staff list and change log, following the same rules as the real
// database (supabase/migrations/*_staff_and_change_log.sql).
import { createHash, randomUUID } from "node:crypto";

/** Accounts the pretend Google offers. All but the stranger are staff; the carer is care staff;
 * the accountant is accounts staff. */
export const testAccounts = [
  "super@example.org",
  "staff@example.org",
  "carer@example.org",
  "accountant@example.org",
  "stranger@example.org",
];

const staff = [
  { id: randomUUID(), email: "super@example.org", name: "Sunita Super", role: "super_admin", active: true, care: false, accounts: false },
  { id: randomUUID(), email: "staff@example.org", name: "Sanjay Staff", role: "staff", active: true, care: false, accounts: false },
  { id: randomUUID(), email: "carer@example.org", name: "Kavita Carer", role: "staff", active: true, care: true, accounts: false },
  { id: randomUUID(), email: "accountant@example.org", name: "Anil Accountant", role: "staff", active: true, care: false, accounts: true },
];
const changeLog = [];
const codes = new Map(); // one-time code -> { email, challenge }
const tokens = new Map(); // access or refresh token -> email

const base64url = (value) => Buffer.from(value).toString("base64url");

function session(email) {
  const now = Math.floor(Date.now() / 1000);
  const user = {
    id: createHash("sha256").update(email).digest("hex").slice(0, 32).replace(/(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-"),
    aud: "authenticated",
    role: "authenticated",
    email,
    app_metadata: { provider: "google", providers: ["google"] },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  const payload = { sub: user.id, email, role: "authenticated", aud: "authenticated", iat: now, exp: now + 3600, session_id: randomUUID() };
  const accessToken = [base64url(JSON.stringify({ alg: "HS256", typ: "JWT" })), base64url(JSON.stringify(payload)), base64url(randomUUID())].join(".");
  const refreshToken = randomUUID();
  tokens.set(accessToken, email);
  tokens.set(refreshToken, email);
  return { access_token: accessToken, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: refreshToken, user };
}

export const activeStaff = (email) => staff.find((s) => s.active && s.email === email);
export const isSuperAdmin = (email) => activeStaff(email)?.role === "super_admin";
export const isCareStaff = (email) => isSuperAdmin(email) || activeStaff(email)?.care === true;
export const isAccountsStaff = (email) => isSuperAdmin(email) || activeStaff(email)?.accounts === true;

/** The signed-in email for a request, if any. */
export const signedInEmail = (headers) => tokens.get((headers.authorization ?? "").replace(/^Bearer /, ""));

/** Adds a change-log entry, as the database's log_change() trigger does. */
export function log(email, action, record, details, table = "staff") {
  changeLog.unshift({
    id: String(changeLog.length + 1),
    changed_at: new Date().toISOString(),
    changed_by: email,
    action,
    table_name: table,
    record_id: record.id,
    details,
  });
}

/** Handles a request if it belongs to sign-in or the staff tables; returns false otherwise. */
export function handleAuth({ method, url, body, headers }, reply, redirect, html) {
  const address = new URL(url, "http://localhost");
  const path = address.pathname;
  const q = address.searchParams;
  const bearer = (headers.authorization ?? "").replace(/^Bearer /, "");
  const me = tokens.get(bearer);

  if (method === "GET" && path === "/auth/v1/authorize") {
    const links = testAccounts
      .map((email) => {
        const next = new URLSearchParams({ email, redirect_to: q.get("redirect_to") ?? "", challenge: q.get("code_challenge") ?? "" });
        return `<li><a href="/auth/v1/test-choose?${next}">${email}</a></li>`;
      })
      .join("");
    return html(`<!doctype html><html lang="en"><title>Choose an account</title><main><h1>Choose an account</h1><ul>${links}</ul></main></html>`);
  }
  if (method === "GET" && path === "/auth/v1/test-choose") {
    const email = q.get("email") ?? "";
    const back = new URL(q.get("redirect_to") ?? "");
    if (!activeStaff(email)) {
      // What Supabase does when the sign-up hook refuses an account.
      back.searchParams.set("error", "access_denied");
      back.searchParams.set("error_description", "This account is not on the Snehabandh staff list.");
      return redirect(back.toString());
    }
    const code = randomUUID();
    codes.set(code, { email, challenge: q.get("challenge") });
    back.searchParams.set("code", code);
    return redirect(back.toString());
  }
  if (method === "POST" && path === "/auth/v1/token") {
    const input = JSON.parse(body || "{}");
    if (q.get("grant_type") === "pkce") {
      const saved = codes.get(input.auth_code);
      codes.delete(input.auth_code);
      const expected = createHash("sha256").update(input.code_verifier ?? "").digest("base64url");
      if (!saved || saved.challenge !== expected) return reply(400, { error: "invalid_grant", error_description: "Bad code" });
      return reply(200, session(saved.email));
    }
    const email = tokens.get(input.refresh_token);
    return email ? reply(200, session(email)) : reply(400, { error: "invalid_grant" });
  }
  if (method === "GET" && path === "/auth/v1/user") {
    return me ? reply(200, session(me).user) : reply(401, { message: "invalid token" });
  }
  if (method === "POST" && path === "/auth/v1/logout") {
    tokens.delete(bearer);
    return reply(204);
  }

  if (path === "/rest/v1/staff") {
    if (!me) return reply(401, { code: "42501", message: "permission denied" });
    if (method === "GET") {
      if (!activeStaff(me)) return reply(200, []);
      const email = q.get("email")?.replace(/^eq\./, "");
      const rows = staff
        .filter((s) => !email || s.email === email)
        .filter((s) => q.get("active") !== "eq.true" || s.active)
        .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
      return reply(200, rows);
    }
    if (method === "POST") {
      if (!isSuperAdmin(me)) return reply(403, { code: "42501", message: "row-level security" });
      const row = JSON.parse(body);
      if (staff.some((s) => s.email === row.email)) return reply(409, { code: "23505", message: "duplicate" });
      const added = { id: randomUUID(), active: true, role: "staff", care: false, accounts: false, ...row };
      staff.push(added);
      log(me, "added", added, { name: added.name, email: added.email, role: added.role, active: true });
      return reply(201);
    }
    if (method === "PATCH") {
      if (!isSuperAdmin(me)) return reply(200, []);
      const person = staff.find((s) => s.id === q.get("id")?.replace(/^eq\./, ""));
      if (!person) return reply(200, []);
      const change = JSON.parse(body);
      const after = { ...person, ...change };
      const othersOk = staff.some((s) => s.id !== person.id && s.active && s.role === "super_admin");
      if (!othersOk && !(after.active && after.role === "super_admin")) {
        return reply(400, { code: "P0001", hint: "last_super_admin", message: "At least one active super admin is required" });
      }
      const details = Object.fromEntries(Object.entries(change).map(([k, v]) => [k, { from: person[k], to: v }]));
      Object.assign(person, change);
      log(me, "changed", person, details);
      return reply(200, [{ id: person.id }]);
    }
  }
  if (path === "/rest/v1/change_log" && method === "GET") {
    if (!me) return reply(401, { code: "42501", message: "permission denied" });
    return reply(200, isSuperAdmin(me) ? changeLog.slice(0, 100) : []);
  }
  return false;
}
