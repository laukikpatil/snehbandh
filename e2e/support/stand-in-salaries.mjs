// The salaries part of the Supabase stand-in (see stand-in-services.mjs). It
// follows the same rules as the real database
// (supabase/migrations/*_accounts_salaries.sql): only super admins add
// employees or change pay; accounts staff read them and record salaries and
// advances; one salary per employee per month; a salary above the set pay,
// or an advance above the approval limit, waits for a super admin who did not
// record it; advances are recovered from salaries, never more than was given.
import { randomUUID } from "node:crypto";
import { accounts, extraLines, settings } from "./stand-in-accounts.mjs";
import { isAccountsStaff, isSuperAdmin, log, signedInEmail } from "./stand-in-auth.mjs";

const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const eq = (q, name) => q.get(name)?.replace(/^eq\./, "");
const employees = [];
const salaries = [];
const advances = [];

const refuse = (reply, hint, message, code = "23514") => reply(400, { code, hint, message });
const denied = (reply, message = "row-level security") => reply(403, { code: "42501", message });

const netOf = (s) =>
  s.base + s.overtime - s.leave_deduction - s.pf - s.esi - s.professional_tax - s.tds - s.advance_recovery - s.other_deduction;
const counts = (x) => x.status === "paid" || x.status === "waiting_approval";
const advanceLeft = (id) =>
  advances.filter((a) => a.employee_id === id && a.status === "paid").reduce((s, a) => s + a.amount, 0) -
  salaries.filter((s) => s.employee_id === id && counts(s)).reduce((s, x) => s + x.advance_recovery, 0);
/** Whether a day passes filters like ["gte.2026-11-01", "lte.2026-11-30"]. */
const inRange = (filters, day) =>
  filters.every((f) => (f.startsWith("gte.") ? day >= f.slice(4) : f.startsWith("lte.") ? day <= f.slice(4) : true));
const nameOf = (id) => employees.find((e) => e.id === id)?.name ?? "";

extraLines.push(() => [
  ...salaries
    .filter((s) => s.status === "paid" && s.net > 0)
    .map((s) => ({
      account_id: s.account_id,
      line_date: s.paid_on,
      amount: -s.net,
      source: "salary",
      source_id: s.id,
      line_id: s.id,
      details: { method: s.method, reference: s.reference ?? null, recorded_by: s.created_by },
      description: s.month.slice(0, 7),
      party: nameOf(s.employee_id),
      category: null,
      recorded_at: s.created_at,
    })),
  ...advances
    .filter((a) => a.status === "paid")
    .map((a) => ({
      account_id: a.account_id,
      line_date: a.given_on,
      amount: -a.amount,
      source: "advance",
      source_id: a.employee_id,
      line_id: a.id,
      details: { method: a.method, reference: null, recorded_by: a.created_by },
      description: a.note,
      party: nameOf(a.employee_id),
      category: null,
      recorded_at: a.created_at,
    })),
]);

/** The checks shared by salaries and advances; returns the employee or replies with a refusal. */
function checkPayment(employeeId, day, accountId, reply) {
  const person = employees.find((e) => e.id === employeeId);
  if (!person || !person.active) return refuse(reply, "employee", "That employee is not active");
  if (day > todayInIndia()) return refuse(reply, "future", "The day cannot be in the future");
  const account = accounts.find((a) => a.id === accountId);
  if (!account || !account.active || day < account.opening_date) return refuse(reply, "account", "Account not in use");
  return person;
}

/** waiting -> paid/rejected by another super admin; paid -> cancelled. Replies and returns false if refused. */
function decide(me, row, change, reply) {
  if (row.status === "waiting_approval" && (change.status === "paid" || change.status === "rejected")) {
    if (!isSuperAdmin(me)) return denied(reply, "Only a super admin can approve a payment"), false;
    if (row.created_by === me) return refuse(reply, "own_payment", "Someone else must approve it"), false;
    return true;
  }
  if (row.status === "paid" && change.status === "cancelled") return true;
  return refuse(reply, "payment_locked", "This payment cannot be changed"), false;
}

/** Handles a request about salaries; returns false otherwise. */
export function handleSalaries({ method, url, body, headers }, reply) {
  const address = new URL(url, "http://localhost");
  const path = address.pathname;
  if (!["/rest/v1/employees", "/rest/v1/salaries", "/rest/v1/staff_advances"].includes(path)) return false;
  const q = address.searchParams;
  const me = signedInEmail(headers);
  if (!me) return reply(401, { code: "42501", message: "permission denied" });
  const allowed = isAccountsStaff(me);
  const withName = (row) => {
    const person = employees.find((e) => e.id === row.employee_id);
    return { ...row, employees: { name: person.name, job_title: person.job_title } };
  };

  if (path === "/rest/v1/employees") {
    if (method === "GET") {
      if (!allowed) return reply(200, []);
      const id = eq(q, "id");
      const rows = employees
        .filter((e) => !id || e.id === id)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((e) => ({
          ...e,
          salaries: salaries.filter((s) => s.employee_id === e.id),
          staff_advances: advances.filter((a) => a.employee_id === e.id),
        }));
      return reply(200, rows);
    }
    if (method === "POST") {
      if (!isSuperAdmin(me)) return denied(reply);
      const { facility_id, ...input } = JSON.parse(body); // eslint-disable-line no-unused-vars
      const person = { id: randomUUID(), ...input, active: true };
      employees.push(person);
      log(me, "added", person, { joined_on: person.joined_on, name: { hidden: true } }, "employees");
      return reply(201, { id: person.id });
    }
    if (method === "PATCH") {
      const person = employees.find((e) => e.id === eq(q, "id"));
      if (!isSuperAdmin(me) || !person) return reply(200, []);
      const change = JSON.parse(body);
      Object.assign(person, change);
      log(me, "changed", person, { monthly_salary: { hidden: true } }, "employees");
      return reply(200, [{ id: person.id }]);
    }
  }

  if (path === "/rest/v1/salaries") {
    if (method === "GET") {
      if (!allowed) return reply(200, []);
      const id = eq(q, "id");
      const month = eq(q, "month");
      const status = eq(q, "status");
      return reply(
        200,
        salaries
          .filter((s) => (!id || s.id === id) && (!month || s.month === month) && (!status || s.status === status))
          .filter((s) => inRange(q.getAll("paid_on"), s.paid_on))
          .map(withName),
      );
    }
    if (method === "POST") {
      if (!allowed) return denied(reply);
      const { facility_id, ...input } = JSON.parse(body); // eslint-disable-line no-unused-vars
      const person = checkPayment(input.employee_id, input.paid_on, input.account_id, reply);
      if (!person?.id) return;
      if (input.month > `${todayInIndia().slice(0, 7)}-01` || input.month < `${person.joined_on.slice(0, 7)}-01`) {
        return refuse(reply, "month", "That month is before they joined or still to come");
      }
      if (salaries.some((s) => s.employee_id === person.id && s.month === input.month && counts(s))) {
        return refuse(reply, "salary_recorded", "That month's salary is already recorded");
      }
      const salary = {
        id: randomUUID(),
        overtime: 0,
        leave_deduction: 0,
        pf: 0,
        esi: 0,
        professional_tax: 0,
        tds: 0,
        advance_recovery: 0,
        other_deduction: 0,
        note: null,
        reference: null,
        ...input,
        base: person.monthly_salary,
        reason: null,
        decided_by: null,
        created_by: me,
        created_at: new Date().toISOString(),
      };
      if (salary.leave_deduction > salary.base) return refuse(reply, "too_much_leave", "Leave is more than the salary");
      if (salary.advance_recovery > advanceLeft(person.id)) return refuse(reply, "advance_too_much", "More than the advance");
      salary.net = netOf(salary);
      if (salary.net < 0) return refuse(reply, null, "violates check constraint");
      salary.status = salary.net > salary.base ? "waiting_approval" : "paid";
      salaries.push(salary);
      log(me, "added", salary, { month: salary.month, status: salary.status, net: { hidden: true } }, "salaries");
      return reply(201, { id: salary.id, status: salary.status });
    }
    if (method === "PATCH") {
      const salary = salaries.find((s) => s.id === eq(q, "id"));
      if (!allowed || !salary) return reply(200, []);
      const change = JSON.parse(body);
      const from = salary.status;
      if (!decide(me, salary, change, reply)) return;
      Object.assign(salary, change, { decided_by: me });
      log(me, "changed", salary, { status: { from, to: salary.status }, reason: { hidden: true } }, "salaries");
      return reply(200, [{ id: salary.id }]);
    }
  }

  if (path === "/rest/v1/staff_advances") {
    if (method === "GET") {
      if (!allowed) return reply(200, []);
      const status = eq(q, "status");
      return reply(200, advances.filter((a) => !status || a.status === status).map(withName));
    }
    if (method === "POST") {
      if (!allowed) return denied(reply);
      const { facility_id, ...input } = JSON.parse(body); // eslint-disable-line no-unused-vars
      const person = checkPayment(input.employee_id, input.given_on, input.account_id, reply);
      if (!person?.id) return;
      const advance = {
        id: randomUUID(),
        ...input,
        status: input.amount > settings.approval_limit ? "waiting_approval" : "paid",
        reason: null,
        decided_by: null,
        created_by: me,
        created_at: new Date().toISOString(),
      };
      advances.push(advance);
      log(me, "added", advance, { status: advance.status, amount: { hidden: true } }, "staff_advances");
      return reply(201, { id: advance.id, status: advance.status });
    }
    if (method === "PATCH") {
      const advance = advances.find((a) => a.id === eq(q, "id"));
      if (!allowed || !advance) return reply(200, []);
      const change = JSON.parse(body);
      const from = advance.status;
      if (!decide(me, advance, change, reply)) return;
      if (change.status === "cancelled" && advanceLeft(advance.employee_id) < advance.amount) {
        return refuse(reply, "advance_recovered", "Already recovered");
      }
      Object.assign(advance, change, { decided_by: me });
      log(me, "changed", advance, { status: { from, to: advance.status }, reason: { hidden: true } }, "staff_advances");
      return reply(200, [{ id: advance.id }]);
    }
  }
  return false;
}
