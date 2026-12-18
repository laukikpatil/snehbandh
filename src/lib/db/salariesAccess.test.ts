import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Salaries (supabase/migrations/*_accounts_salaries.sql): only super admins
// add employees or change pay; accounts staff read them and record salaries
// and advances; one salary per employee per month; a salary above the set
// pay waits for another super admin; advances are recovered from salaries,
// never more than was given; nothing is deleted; paid salaries and advances
// leave the cash book; the change log hides pay.

let db: TestDatabase;

const SUPER = "super@example.org";
const SUPER2 = "second.super@example.org";
const ACCOUNTS = "accounts@example.org";
const STAFF = "staff@example.org";

let bank: string;
let cashBox: string;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer(async (tx) => {
    await tx.query(
      `insert into public.staff (email, name, role, accounts) values
         ($1, 'Super Admin', 'super_admin', false),
         ($2, 'Second Super', 'super_admin', false),
         ($3, 'Asha Accounts', 'staff', true),
         ($4, 'Staff Member', 'staff', false)`,
      [SUPER, SUPER2, ACCOUNTS, STAFF],
    );
    const accounts = await tx.query<{ id: string; kind: string }>("select id, kind from public.money_accounts");
    cashBox = accounts.rows.find((a) => a.kind === "cash")!.id;
    bank = accounts.rows.find((a) => a.kind === "bank")!.id;
  });
}, 30_000);

afterAll(() => db.close());

const addEmployee = (email: string, name = "Sunita Pawar", salary = 15000, joined = "2025-04-01") =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.employees (facility_id, name, job_title, joined_on, monthly_salary, pf)
       values ('kagal', $1, 'Cook', $2, $3, true) returning id`,
      [name, joined, salary],
    );
    return rows[0].id;
  });

type SalaryInput = Partial<{
  month: string;
  overtime: number;
  leave: number;
  pf: number;
  recovery: number;
  paidOn: string;
}>;

const paySalary = (email: string, employee: string, input: SalaryInput = {}) =>
  db.asUser(email, async (tx) => {
    const v = { month: "2026-12-01", overtime: 0, leave: 0, pf: 1800, recovery: 0, paidOn: "2026-12-10", ...input };
    const { rows } = await tx.query<{ id: string; base: number; net: number; status: string }>(
      `insert into public.salaries (facility_id, employee_id, month, overtime, leave_deduction, pf, advance_recovery,
                                    paid_on, account_id, method)
       values ('kagal', $1, $2, $3, $4, $5, $6, $7, $8, 'bank') returning id, base, net, status`,
      [employee, v.month, v.overtime, v.leave, v.pf, v.recovery, v.paidOn, bank],
    );
    return rows[0];
  });

const giveAdvance = (email: string, employee: string, amount: number) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ id: string; status: string }>(
      `insert into public.staff_advances (facility_id, employee_id, given_on, account_id, amount, method, note)
       values ('kagal', $1, '2026-12-05', $2, $3, 'cash', 'Festival advance') returning id, status`,
      [employee, cashBox, amount],
    );
    return rows[0];
  });

const decide = (email: string, table: string, id: string, status: string, reason: string | null = null) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ status: string; decided_by: string }>(
      `update public.${table} set status = $2, reason = $3 where id = $1 returning status, decided_by`,
      [id, status, reason],
    );
    return rows;
  });

describe("employees", () => {
  it("lets only super admins add employees or change pay; accounts staff read them", async () => {
    const id = await addEmployee(SUPER);
    await expect(addEmployee(ACCOUNTS, "Ravi More")).rejects.toThrow(/row-level security/);
    const changed = await db.asUser(ACCOUNTS, (tx) =>
      tx.query("update public.employees set monthly_salary = 99000 where id = $1 returning id", [id]),
    );
    expect(changed.rows).toEqual([]);
    const seen = await db.asUser(ACCOUNTS, (tx) => tx.query("select name from public.employees where id = $1", [id]));
    expect(seen.rows).toEqual([{ name: "Sunita Pawar" }]);
    const hidden = await db.asUser(STAFF, (tx) => tx.query("select id from public.employees"));
    expect(hidden.rows).toEqual([]);
    await expect(db.asAnon((tx) => tx.query("select name from public.employees"))).rejects.toThrow(/permission denied/);
  });

  it("keeps pay and names out of the change log", async () => {
    const id = await addEmployee(SUPER, "Meera Jadhav", 12000);
    await db.asUser(SUPER, (tx) => tx.query("update public.employees set monthly_salary = 13000 where id = $1", [id]));
    const log = await db.asServer((tx) =>
      tx.query<{ details: unknown }>("select details from public.change_log where record_id = $1", [id]),
    );
    const text = JSON.stringify(log.rows);
    expect(text).not.toContain("Meera");
    expect(text).not.toContain("13000");
    expect(text).not.toContain("12000");
  });
});

describe("salaries", () => {
  it("takes the set pay, works out the net, and allows one salary per month", async () => {
    const id = await addEmployee(SUPER, "Kiran Shinde", 15000);
    const paid = await paySalary(ACCOUNTS, id, { leave: 1000 });
    expect(paid).toMatchObject({ base: 15000, net: 12200, status: "paid" });
    await expect(paySalary(ACCOUNTS, id)).rejects.toThrow(/already recorded/);
    await expect(paySalary(STAFF, id, { month: "2026-11-01" })).rejects.toThrow(/row-level security/);
  });

  it("refuses a month still to come, a month before joining, too much leave or a negative net", async () => {
    const id = await addEmployee(SUPER, "Nitin Patil", 10000, "2026-11-15");
    await expect(paySalary(ACCOUNTS, id, { month: "2099-01-01" })).rejects.toThrow(/still to come/);
    await expect(paySalary(ACCOUNTS, id, { month: "2026-10-01" })).rejects.toThrow(/before they joined/);
    await expect(paySalary(ACCOUNTS, id, { leave: 10001 })).rejects.toThrow(/more than the salary/);
    await expect(paySalary(ACCOUNTS, id, { leave: 9000, pf: 1500 })).rejects.toThrow(/check constraint/);
    await expect(paySalary(ACCOUNTS, id, { paidOn: "2099-01-01" })).rejects.toThrow(/future/);
  });

  it("holds a salary above the set pay until another super admin approves it", async () => {
    const id = await addEmployee(SUPER, "Pooja Kamble", 12000);
    const waiting = await paySalary(ACCOUNTS, id, { overtime: 3000, pf: 1000 });
    expect(waiting).toMatchObject({ net: 14000, status: "waiting_approval" });
    await expect(decide(ACCOUNTS, "salaries", waiting.id, "paid")).rejects.toThrow(/Only a super admin/);
    expect(await decide(SUPER, "salaries", waiting.id, "paid")).toEqual([{ status: "paid", decided_by: SUPER }]);

    const other = await addEmployee(SUPER, "Ajay Sawant", 12000);
    const own = await paySalary(SUPER, other, { overtime: 2000, pf: 0 });
    await expect(decide(SUPER, "salaries", own.id, "paid")).rejects.toThrow(/Someone else/);
    expect(await decide(SUPER2, "salaries", own.id, "rejected", "Overtime not agreed")).toEqual([
      { status: "rejected", decided_by: SUPER2 },
    ]);
    // Rejected, so the month can be recorded again.
    expect((await paySalary(ACCOUNTS, other, { pf: 0 })).status).toBe("paid");
  });

  it("cancels a paid salary with a reason, never edits or deletes it", async () => {
    const id = await addEmployee(SUPER, "Lata Gaikwad", 9000);
    const paid = await paySalary(ACCOUNTS, id, { pf: 0 });
    await expect(decide(ACCOUNTS, "salaries", paid.id, "cancelled")).rejects.toThrow(/check constraint/);
    expect((await decide(ACCOUNTS, "salaries", paid.id, "cancelled", "Wrong month"))[0].status).toBe("cancelled");
    await expect(
      db.asUser(ACCOUNTS, (tx) => tx.query("update public.salaries set pf = 1 where id = $1", [paid.id])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("delete from public.salaries where id = $1", [paid.id])),
    ).rejects.toThrow(/permission denied/);
  });

  it("refuses a salary for an employee who has left", async () => {
    const id = await addEmployee(SUPER, "Ganesh Mane", 8000);
    await db.asUser(SUPER, (tx) => tx.query("update public.employees set active = false where id = $1", [id]));
    await expect(paySalary(ACCOUNTS, id, { pf: 0 })).rejects.toThrow(/not active/);
  });
});

describe("advances", () => {
  it("recovers an advance from salaries, never more than was given", async () => {
    const id = await addEmployee(SUPER, "Swati Kale", 14000);
    const advance = await giveAdvance(ACCOUNTS, id, 3000);
    expect(advance.status).toBe("paid");
    await expect(paySalary(ACCOUNTS, id, { recovery: 3500, month: "2026-11-01" })).rejects.toThrow(/advance still to recover/);
    expect((await paySalary(ACCOUNTS, id, { recovery: 2000, month: "2026-11-01" })).net).toBe(10200);
    // Partly recovered, so it can no longer be cancelled.
    await expect(decide(ACCOUNTS, "staff_advances", advance.id, "cancelled", "Given by mistake")).rejects.toThrow(
      /already recovered/,
    );
    await expect(paySalary(ACCOUNTS, id, { recovery: 1001 })).rejects.toThrow(/advance still to recover/);
    expect((await paySalary(ACCOUNTS, id, { recovery: 1000 })).status).toBe("paid");
  });

  it("holds a large advance for a super admin, and lets only accounts staff give one", async () => {
    const id = await addEmployee(SUPER, "Rahul Desai", 20000);
    expect((await giveAdvance(ACCOUNTS, id, 12000)).status).toBe("waiting_approval");
    await expect(giveAdvance(STAFF, id, 500)).rejects.toThrow(/row-level security/);
    // A waiting advance cannot be recovered yet.
    await expect(paySalary(ACCOUNTS, id, { recovery: 500 })).rejects.toThrow(/advance still to recover/);
  });
});

describe("the cash book", () => {
  it("shows paid salaries and advances as money out", async () => {
    const id = await addEmployee(SUPER, "Asha Bhosale", 11000);
    await giveAdvance(ACCOUNTS, id, 700);
    await paySalary(ACCOUNTS, id, { pf: 1000, recovery: 700 });
    const { rows } = await db.asServer((tx) =>
      tx.query<{ source: string; amount: number; party: string }>(
        "select source, amount, party from public.money_lines('kagal') where party = 'Asha Bhosale' order by amount",
      ),
    );
    expect(rows).toEqual([
      { source: "salary", amount: -9300, party: "Asha Bhosale" },
      { source: "advance", amount: -700, party: "Asha Bhosale" },
    ]);
  });
});
