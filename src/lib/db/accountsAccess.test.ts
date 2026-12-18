import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// The cash book (supabase/migrations/*_accounts_foundations.sql): only
// accounts staff (super admins and staff with the accounts mark) see money
// matters; only super admins change accounts, categories and settings;
// entries follow the rules and are cancelled, never deleted; stay payments
// join the right account; and balances run correctly.

let db: TestDatabase;

const SUPER = "super@example.org";
const ACCOUNTS = "accounts@example.org";
const STAFF = "staff@example.org";

let cashBox: string;
let bank: string;
let donations: string;
let groceries: string;

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer(async (tx) => {
    await tx.query(
      `insert into public.staff (email, name, role, accounts) values
         ($1, 'Super Admin', 'super_admin', false),
         ($2, 'Asha Accounts', 'staff', true),
         ($3, 'Staff Member', 'staff', false)`,
      [SUPER, ACCOUNTS, STAFF],
    );
    const accounts = await tx.query<{ id: string; kind: string }>("select id, kind from public.money_accounts");
    cashBox = accounts.rows.find((a) => a.kind === "cash")!.id;
    bank = accounts.rows.find((a) => a.kind === "bank")!.id;
    const cats = await tx.query<{ id: string; name: string }>("select id, name from public.money_categories");
    donations = cats.rows.find((c) => c.name === "Donations received")!.id;
    groceries = cats.rows.find((c) => c.name === "Food and groceries")!.id;
    await tx.query("update public.money_accounts set opening_balance = 1000 where id = $1", [cashBox]);
  });

  // Two stay payments: one in cash, one by UPI.
  await db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>(
      "insert into public.room_types (facility_id, name) values ('kagal', 'Single room') returning id",
    );
    const room = await tx.query<{ id: string }>("select public.save_room(null, $1, '101', 1) as id", [type.rows[0].id]);
    const bed = await tx.query<{ id: string }>("select id from public.beds where room_id = $1", [room.rows[0].id]);
    const booking = await tx.query<{ id: string }>(
      `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
       values ('kagal', $1, 'Kamala Deshpande', '98765 43210', 'short', '2026-12-02', '2026-12-09') returning id`,
      [bed.rows[0].id],
    );
    for (const [amount, method] of [[3000, "cash"], [7000, "upi"]] as const) {
      await tx.query(
        `insert into public.payments (facility_id, booking_id, amount, method, paid_on, payer_name)
         values ('kagal', $1, $2, $3, '2026-12-05', 'Anil Deshpande')`,
        [booking.rows[0].id, amount, method],
      );
    }
  });
}, 30_000);

afterAll(() => db.close());

const income = (email: string, extra: Partial<Record<string, string | number>> = {}) =>
  db.asUser(email, async (tx) => {
    const v = { entry_date: "2026-12-06", account_id: cashBox, category_id: donations, amount: 500, ...extra };
    const { rows } = await tx.query<{ id: string; created_by: string }>(
      `insert into public.money_entries (facility_id, kind, entry_date, account_id, category_id, amount, party, description, method)
       values ('kagal', 'income', $1, $2, $3, $4, 'Ravi Patil', 'Donation for Diwali', 'cash') returning id, created_by`,
      [v.entry_date, v.account_id, v.category_id, v.amount],
    );
    return rows[0];
  });

const transfer = (email: string, amount: number, day = "2026-12-07") =>
  db.asUser(email, (tx) =>
    tx.query(
      `insert into public.money_entries (facility_id, kind, entry_date, account_id, to_account_id, amount, description)
       values ('kagal', 'transfer', $1, $2, $3, $4, 'Cash deposited in the bank')`,
      [day, cashBox, bank, amount],
    ),
  );

type Book = { opening: number; lines: { amount: number; balance: number; source: string; category: string | null }[] };
const book = (email: string, account: string, from = "2026-12-01", to = "2026-12-31") =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ b: Book }>("select public.cash_book($1, $2, $3) as b", [account, from, to]);
    return rows[0].b;
  });

describe("who sees money matters", () => {
  it("shows accounts and categories to accounts staff and super admins only", async () => {
    for (const email of [SUPER, ACCOUNTS]) {
      const { rows } = await db.asUser(email, (tx) => tx.query("select name from public.money_accounts"));
      expect(rows).toHaveLength(2);
    }
    const staff = await db.asUser(STAFF, (tx) => tx.query("select name from public.money_categories"));
    expect(staff.rows).toHaveLength(0);
    await expect(db.asAnon((tx) => tx.query("select name from public.money_accounts"))).rejects.toThrow(/permission denied/);
    await expect(book(STAFF, cashBox)).rejects.toThrow(/Only accounts staff/);
  });

  it("lets only super admins change accounts, categories and settings", async () => {
    const tryAs = (email: string) =>
      db.asUser(email, async (tx) => {
        const a = await tx.query("update public.money_accounts set name = 'Main cash box' where id = $1 returning id", [cashBox]);
        const s = await tx.query("update public.accounts_settings set approval_limit = 5000 returning facility_id");
        return a.rows.length + s.rows.length;
      });
    expect(await tryAs(ACCOUNTS)).toBe(0);
    expect(await tryAs(SUPER)).toBe(2);
    await expect(
      db.asUser(ACCOUNTS, (tx) =>
        tx.query("insert into public.money_categories (facility_id, name, direction) values ('kagal', 'Rent', 'out')"),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("lets a super admin give a staff member the accounts mark", async () => {
    const { rows } = await db.asUser(SUPER, (tx) =>
      tx.query("update public.staff set accounts = true where email = $1 returning accounts", [STAFF]),
    );
    expect(rows).toEqual([{ accounts: true }]);
    const seen = await db.asUser(STAFF, (tx) => tx.query("select id from public.money_accounts"));
    expect(seen.rows).toHaveLength(2);
    await db.asUser(SUPER, (tx) => tx.query("update public.staff set accounts = false where email = $1", [STAFF]));
  });
});

describe("recording money", () => {
  it("records income and a transfer, and keeps who recorded it", async () => {
    const entry = await income(ACCOUNTS);
    expect(entry.created_by).toBe(ACCOUNTS);
    await transfer(ACCOUNTS, 2000);
    await expect(income(STAFF)).rejects.toThrow(/row-level security/);
  });

  it("refuses a future day, a day before the account started, a money-out category and the same account twice", async () => {
    await expect(income(ACCOUNTS, { entry_date: "2099-01-01" })).rejects.toThrow(/future/);
    await expect(income(ACCOUNTS, { entry_date: "2026-11-30" })).rejects.toThrow(/not in use/);
    await expect(income(ACCOUNTS, { category_id: groceries })).rejects.toThrow(/category/);
    await expect(
      db.asUser(ACCOUNTS, (tx) =>
        tx.query(
          `insert into public.money_entries (facility_id, kind, entry_date, account_id, to_account_id, amount, description)
           values ('kagal', 'transfer', '2026-12-07', $1, $1, 100, 'Nowhere')`,
          [cashBox],
        ),
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("cancels with a reason, never deletes, and never changes a cancelled entry", async () => {
    const entry = await income(ACCOUNTS, { amount: 999 });
    await expect(
      db.asUser(ACCOUNTS, (tx) => tx.query("update public.money_entries set status = 'cancelled' where id = $1", [entry.id])),
    ).rejects.toThrow(/check constraint/);
    await db.asUser(ACCOUNTS, (tx) =>
      tx.query("update public.money_entries set status = 'cancelled', cancel_reason = 'Typed twice' where id = $1", [entry.id]),
    );
    await expect(
      db.asUser(SUPER, (tx) =>
        tx.query("update public.money_entries set status = 'recorded', cancel_reason = null where id = $1", [entry.id]),
      ),
    ).rejects.toThrow(/cannot be changed/);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("delete from public.money_entries where id = $1", [entry.id])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("update public.money_entries set amount = 1 where id = $1", [entry.id])),
    ).rejects.toThrow(/permission denied/);
  });

  it("keeps the payer and description out of the change log", async () => {
    const { rows } = await db.asServer((tx) =>
      tx.query<{ details: Record<string, unknown> }>(
        "select details from public.change_log where table_name = 'money_entries' and action = 'added' limit 1",
      ),
    );
    expect(rows[0].details.amount).toBeDefined();
    expect(rows[0].details.party).toBeUndefined();
    expect(rows[0].details.description).toBeUndefined();
    expect(JSON.stringify(rows[0].details)).not.toContain("Ravi Patil");
  });
});

describe("the cash book", () => {
  it("runs the cash box balance from the opening balance through payments, income and transfers", async () => {
    const b = await book(ACCOUNTS, cashBox);
    expect(b.opening).toBe(1000);
    // Cash stay payment +3000 (5 Dec), donation +500 (6 Dec), deposit -2000 (7 Dec); the cancelled entry is left out.
    expect(b.lines.map((l) => [l.source, l.amount, l.balance])).toEqual([
      ["stay_payment", 3000, 4000],
      ["entry", 500, 4500],
      ["entry", -2000, 2500],
    ]);
    expect(b.lines[1].category).toBe("Donations received");
  });

  it("puts UPI stay payments and deposits in the bank account", async () => {
    const b = await book(SUPER, bank);
    expect(b.lines.map((l) => [l.source, l.amount, l.balance])).toEqual([
      ["stay_payment", 7000, 7000],
      ["entry", 2000, 9000],
    ]);
  });

  it("starts a later period from the balance carried forward", async () => {
    const b = await book(ACCOUNTS, cashBox, "2026-12-07");
    expect(b.opening).toBe(4500);
    expect(b.lines).toHaveLength(1);
  });

  it("gives each account's balance at the end of a day", async () => {
    const { rows } = await db.asUser(ACCOUNTS, (tx) =>
      tx.query<{ account_id: string; balance: string }>("select * from public.account_balances('kagal', '2026-12-06')"),
    );
    const balance = Object.fromEntries(rows.map((r) => [r.account_id, Number(r.balance)]));
    expect(balance[cashBox]).toBe(4500);
    expect(balance[bank]).toBe(7000);
  });
});
