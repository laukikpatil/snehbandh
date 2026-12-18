import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Balances and hand-over (supabase/migrations/*_accounts_balances.sql):
// cash counts keep the book balance beside the count and need a note for a
// difference; bank statement lines are added once and paired with recorded
// lines of the same amount; months close in order and nothing dated in a
// closed month can then change; the hand-over is for accounts staff only.

let db: TestDatabase;

const SUPER = "super@example.org";
const ACCOUNTS = "accounts@example.org";
const STAFF = "staff@example.org";

let bank: string;
let cashBox: string;
let donations: string;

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
    // Starting in January, so that whole months are over and can be closed.
    await tx.query("update public.money_accounts set opening_date = '2026-01-01'");
    await tx.query("update public.money_accounts set opening_balance = 5000 where kind = 'cash'");
    const accounts = await tx.query<{ id: string; kind: string }>("select id, kind from public.money_accounts");
    cashBox = accounts.rows.find((a) => a.kind === "cash")!.id;
    bank = accounts.rows.find((a) => a.kind === "bank")!.id;
    const cat = await tx.query<{ id: string }>("select id from public.money_categories where name = 'Donations received'");
    donations = cat.rows[0].id;
  });
}, 30_000);

afterAll(() => db.close());

const income = (account: string, day: string, amount: number, email = ACCOUNTS) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.money_entries (facility_id, kind, entry_date, account_id, category_id, amount, description, method)
       values ('kagal', 'income', $1, $2, $3, $4, 'Donation', 'cash') returning id`,
      [day, account, donations, amount],
    );
    return rows[0].id;
  });

const count = (counted: number, note: string | null = null, day = "2026-02-10", email = ACCOUNTS) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ book_balance: string; difference: string }>(
      `insert into public.cash_counts (facility_id, account_id, counted_on, counted, note)
       values ('kagal', $1, $2, $3, $4) returning book_balance, difference`,
      [cashBox, day, counted, note],
    );
    return rows[0];
  });

const addLines = (lines: object[], email = ACCOUNTS, account = bank) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ result: { added: number; skipped: number; paired: number } }>(
      "select public.add_statement_lines($1, $2::jsonb) as result",
      [account, JSON.stringify(lines)],
    );
    return rows[0].result;
  });

const closeUntil = (day: string, email = SUPER) =>
  db.asUser(email, (tx) =>
    tx.query("update public.accounts_settings set closed_until = $1 where facility_id = 'kagal' returning closed_until", [
      day,
    ]),
  );

describe("cash counts", () => {
  it("keeps the book balance beside the count", async () => {
    await income(cashBox, "2026-02-01", 1000);
    expect(await count(6000)).toMatchObject({ book_balance: 6000, difference: 0 });
  });

  it("needs a note when the cash differs from the book", async () => {
    await expect(count(5900)).rejects.toThrow(/Say why/);
    expect(await count(5900, "Counted twice; ₹100 short")).toMatchObject({ difference: -100 });
  });

  it("refuses a bank account, a future day, and staff without the accounts mark", async () => {
    await expect(
      db.asUser(ACCOUNTS, (tx) =>
        tx.query(
          `insert into public.cash_counts (facility_id, account_id, counted_on, counted) values ('kagal', $1, '2026-02-10', 0)`,
          [bank],
        ),
      ),
    ).rejects.toThrow(/not in use/);
    await expect(count(6000, null, "2099-01-01")).rejects.toThrow(/future/);
    await expect(count(6000, null, "2026-02-10", STAFF)).rejects.toThrow(/row-level security/);
    const hidden = await db.asUser(STAFF, (tx) => tx.query("select id from public.cash_counts"));
    expect(hidden.rows).toEqual([]);
  });

  it("cannot be changed or deleted", async () => {
    await expect(db.asUser(SUPER, (tx) => tx.query("update public.cash_counts set counted = 1"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.asUser(SUPER, (tx) => tx.query("delete from public.cash_counts"))).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("bank statements", () => {
  it("adds lines once and pairs them with recorded lines of the same amount", async () => {
    const entry = await income(bank, "2026-03-03", 2500);
    const result = await addLines([
      { date: "2026-03-04", amount_paise: 250000, description: "UPI/DONATION/REF1", reference: "REF1" },
      { date: "2026-03-05", amount_paise: -1770, description: "SMS CHARGES" },
    ]);
    expect(result).toEqual({ added: 2, skipped: 0, paired: 1 });
    const again = await addLines([
      { date: "2026-03-04", amount_paise: 250000, description: "UPI/DONATION/REF1", reference: "REF1" },
    ]);
    expect(again).toEqual({ added: 0, skipped: 1, paired: 0 });
    const lines = await db.asUser(ACCOUNTS, (tx) =>
      tx.query<{ matched_id: string | null; matched_by: string | null }>(
        "select matched_id, matched_by from public.bank_statement_lines order by line_date",
      ),
    );
    expect(lines.rows).toEqual([
      { matched_id: entry, matched_by: ACCOUNTS },
      { matched_id: null, matched_by: null },
    ]);
  });

  it("pairs by hand only with a line of this account and amount, and each line once", async () => {
    const entry = await income(bank, "2026-03-20", 700);
    await addLines([
      { date: "2026-03-28", amount_paise: 70000, description: "CASH DEPOSIT" },
      { date: "2026-03-29", amount_paise: 70000, description: "CASH DEPOSIT 2" },
    ]);
    const pair = (description: string, id: string) =>
      db.asUser(ACCOUNTS, (tx) =>
        tx.query(
          "update public.bank_statement_lines set matched_source = 'entry', matched_id = $2 where description = $1",
          [description, id],
        ),
      );
    const other = await income(bank, "2026-03-20", 900);
    await expect(pair("CASH DEPOSIT", other)).rejects.toThrow(/not in this account with this amount/);
    await pair("CASH DEPOSIT", entry);
    await expect(pair("CASH DEPOSIT 2", entry)).rejects.toThrow(/duplicate key/);
  });

  it("refuses a cash box, a future day and staff without the accounts mark", async () => {
    await expect(addLines([{ date: "2026-03-04", amount_paise: 100, description: "X" }], ACCOUNTS, cashBox)).rejects.toThrow(
      /not a bank account/,
    );
    await expect(addLines([{ date: "2099-03-04", amount_paise: 100, description: "X" }])).rejects.toThrow(/future/);
    await expect(addLines([{ date: "2026-03-04", amount_paise: 100, description: "X" }], STAFF)).rejects.toThrow(
      /Only accounts staff/,
    );
  });
});

describe("closing the books", () => {
  it("lets only super admins close a month that is over, in order, never opening it again", async () => {
    const byAccounts = await closeUntil("2026-01-31", ACCOUNTS);
    expect(byAccounts.rows).toEqual([]);
    await expect(closeUntil("2026-01-15")).rejects.toThrow(/end of a month/);
    await expect(closeUntil("2099-01-31")).rejects.toThrow(/once it is over/);
    await closeUntil("2026-01-31");
    await expect(closeUntil("2025-12-31")).rejects.toThrow(/cannot be opened again/);
  });

  it("refuses closing while a payment in the month waits for approval", async () => {
    const waiting = await db.asServer(async (tx) => {
      const bill = await tx.query<{ id: string }>(
        `insert into public.bills (facility_id, vendor, bill_date, category_id, description, amount, created_by)
         select 'kagal', 'Builder', '2026-02-02', id, 'Roof repair', 50000, $1 from public.money_categories
         where name = 'Repairs and maintenance' returning id`,
        [ACCOUNTS],
      );
      const pay = await tx.query<{ id: string }>(
        `insert into public.bill_payments (facility_id, bill_id, paid_on, account_id, amount, method, status, created_by)
         values ('kagal', $1, '2026-02-03', $2, 50000, 'bank', 'waiting_approval', $3) returning id`,
        [bill.rows[0].id, bank, ACCOUNTS],
      );
      return pay.rows[0].id;
    });
    await expect(closeUntil("2026-02-28")).rejects.toThrow(/wait for approval/);
    await db.asUser(SUPER, (tx) =>
      tx.query("update public.bill_payments set status = 'rejected', reason = 'Not agreed' where id = $1", [waiting]),
    );
    await closeUntil("2026-02-28");
  });

  it("refuses new lines and cancellations dated in a closed month", async () => {
    const before = await db.asServer(async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.money_entries (facility_id, kind, entry_date, account_id, category_id, amount, description, created_by)
         values ('kagal', 'income', '2026-03-01', $1, $2, 300, 'Gift', $3) returning id`,
        [cashBox, donations, ACCOUNTS],
      );
      return rows[0].id;
    });
    await closeUntil("2026-03-31");
    await expect(income(cashBox, "2026-03-15", 100)).rejects.toThrow(/month is closed/);
    await expect(count(6300, null, "2026-03-10")).resolves.toBeDefined();
    await expect(
      db.asUser(ACCOUNTS, (tx) =>
        tx.query("update public.money_entries set status = 'cancelled', cancel_reason = 'Wrong day' where id = $1", [
          before,
        ]),
      ),
    ).rejects.toThrow(/month is closed/);
    await expect(income(cashBox, "2026-04-01", 100)).resolves.toBeDefined();
  });
});

describe("hand-over", () => {
  it("gives accounts staff every line with its details, and nobody else", async () => {
    const lines = await db.asUser(ACCOUNTS, (tx) =>
      tx.query<{ source: string; amount: number; account: string; recorded_by: string }>(
        "select source, amount, account, recorded_by from public.handover_lines('kagal', '2026-02-01', '2026-02-28')",
      ),
    );
    expect(lines.rows).toEqual([{ source: "entry", amount: 1000, account: "Cash box", recorded_by: ACCOUNTS }]);
    await expect(
      db.asUser(STAFF, (tx) => tx.query("select * from public.handover_lines('kagal', '2026-02-01', '2026-02-28')")),
    ).rejects.toThrow(/Only accounts staff/);
    await expect(
      db.asAnon((tx) => tx.query("select * from public.handover_lines('kagal', '2026-02-01', '2026-02-28')")),
    ).rejects.toThrow(/permission denied/);
  });
});
