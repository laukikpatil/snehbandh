import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Bills and expenses (supabase/migrations/*_accounts_bills.sql): only
// accounts staff record and see bills; any staff member can send a bill
// photo to the accounts inbox and sees only what they sent; payments never
// exceed the bill; payments above the approval limit wait for a super admin
// who did not record them; nothing is deleted; paid bills leave the cash book.

let db: TestDatabase;

const SUPER = "super@example.org";
const SUPER2 = "second.super@example.org";
const ACCOUNTS = "accounts@example.org";
const STAFF = "staff@example.org";
const PHOTO = "0b9e7c52-6a3b-4c1d-9e2f-1a2b3c4d5e6f.jpg";

let cashBox: string;
let bank: string;
let groceries: string;
let donations: string;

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
    const cats = await tx.query<{ id: string; name: string }>("select id, name from public.money_categories");
    groceries = cats.rows.find((c) => c.name === "Food and groceries")!.id;
    donations = cats.rows.find((c) => c.name === "Donations received")!.id;
    await tx.query("update public.money_accounts set opening_balance = 20000 where id = $1", [cashBox]);
  });
}, 30_000);

afterAll(() => db.close());

type BillInput = Partial<{
  vendor: string;
  billNumber: string | null;
  billDate: string;
  category: string;
  amount: number;
  photo: string | null;
  submission: string | null;
  paidOn: string | null;
  account: string;
}>;

/** Records a bill (and, with paidOn, its payment in cash) through record_bill. */
const recordBill = (email: string, input: BillInput = {}) =>
  db.asUser(email, async (tx) => {
    const v = {
      vendor: "Kagal Kirana Stores",
      billNumber: "INV-101",
      billDate: "2026-12-04",
      category: groceries,
      amount: 2400,
      photo: null,
      submission: null,
      paidOn: null,
      account: cashBox,
      ...input,
    };
    const { rows } = await tx.query<{ result: { bill_id: string; payment_status: string | null } }>(
      `select public.record_bill('kagal', $1, $2, $3, null, $4, 'Groceries for the week', $5, null, null, $6, $7,
                                 $8, $9, 'cash', null) as result`,
      [v.vendor, v.billNumber, v.billDate, v.category, v.amount, v.photo, v.submission, v.paidOn, v.account],
    );
    return rows[0].result;
  });

const pay = (email: string, billId: string, amount: number, extra: Partial<{ paidOn: string; account: string }> = {}) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ id: string; status: string }>(
      `insert into public.bill_payments (facility_id, bill_id, paid_on, account_id, amount, method)
       values ('kagal', $1, $2, $3, $4, 'bank') returning id, status`,
      [billId, extra.paidOn ?? "2026-12-06", extra.account ?? bank, amount],
    );
    return rows[0];
  });

const decide = (email: string, paymentId: string, status: string, reason: string | null = null) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ status: string; decided_by: string }>(
      "update public.bill_payments set status = $2, reason = $3 where id = $1 returning status, decided_by",
      [paymentId, status, reason],
    );
    return rows;
  });

describe("who sees and records bills", () => {
  it("lets accounts staff record a bill, and nobody else", async () => {
    const saved = await recordBill(ACCOUNTS);
    expect(saved.payment_status).toBeNull();
    await expect(recordBill(STAFF)).rejects.toThrow(/row-level security/);
    await expect(db.asAnon((tx) => tx.query("select vendor from public.bills"))).rejects.toThrow(/permission denied/);
    const seen = await db.asUser(STAFF, (tx) => tx.query("select id from public.bills"));
    expect(seen.rows).toEqual([]);
  });

  it("refuses a bill dated in the future or with a money-in category", async () => {
    await expect(recordBill(ACCOUNTS, { billDate: "2099-01-01" })).rejects.toThrow(/future/);
    await expect(recordBill(ACCOUNTS, { category: donations })).rejects.toThrow(/category/);
  });

  it("records an everyday expense and its payment together, or neither", async () => {
    const saved = await recordBill(ACCOUNTS, { billNumber: null, amount: 300, paidOn: "2026-12-05" });
    expect(saved.payment_status).toBe("paid");
    // The cash box is not in use before its opening day, so the whole expense is refused.
    const before = await db.asServer((tx) => tx.query("select count(*)::int as n from public.bills"));
    await expect(recordBill(ACCOUNTS, { amount: 200, billDate: "2026-11-20", paidOn: "2026-11-20" })).rejects.toThrow(
      /not in use/,
    );
    const after = await db.asServer((tx) => tx.query("select count(*)::int as n from public.bills"));
    expect(after.rows).toEqual(before.rows);
  });
});

describe("paying a bill", () => {
  it("allows part payments but never more than is left to pay", async () => {
    const { bill_id } = await recordBill(ACCOUNTS, { billNumber: "INV-200", amount: 5000 });
    expect((await pay(ACCOUNTS, bill_id, 3000)).status).toBe("paid");
    await expect(pay(ACCOUNTS, bill_id, 2500)).rejects.toThrow(/more than is left/);
    expect((await pay(ACCOUNTS, bill_id, 2000)).status).toBe("paid");
  });

  it("refuses a payment dated in the future", async () => {
    const { bill_id } = await recordBill(ACCOUNTS, { billNumber: "INV-201", amount: 100 });
    await expect(pay(ACCOUNTS, bill_id, 100, { paidOn: "2099-01-01" })).rejects.toThrow(/future/);
  });

  it("holds a payment above the limit until another super admin approves it", async () => {
    const { bill_id } = await recordBill(ACCOUNTS, { billNumber: "INV-300", amount: 15000 });
    const waiting = await pay(ACCOUNTS, bill_id, 15000);
    expect(waiting.status).toBe("waiting_approval");
    // Accounts staff cannot approve; nor can a super admin approve their own.
    await expect(decide(ACCOUNTS, waiting.id, "paid")).rejects.toThrow(/Only a super admin/);
    const ownBill = await recordBill(SUPER, { billNumber: "INV-301", amount: 12000 });
    const own = await pay(SUPER, ownBill.bill_id, 12000);
    await expect(decide(SUPER, own.id, "paid")).rejects.toThrow(/Someone else/);
    expect(await decide(SUPER2, own.id, "paid")).toEqual([{ status: "paid", decided_by: SUPER2 }]);
    expect(await decide(SUPER, waiting.id, "rejected", "Price not agreed")).toEqual([
      { status: "rejected", decided_by: SUPER },
    ]);
    // A rejected payment no longer counts, and cannot be changed again.
    expect((await pay(ACCOUNTS, bill_id, 9000)).status).toBe("paid");
    await expect(decide(SUPER2, waiting.id, "paid")).rejects.toThrow(/cannot be changed/);
  });

  it("cancels a paid payment with a reason, never deletes or edits it", async () => {
    const { bill_id } = await recordBill(ACCOUNTS, { billNumber: "INV-400", amount: 800 });
    const paid = await pay(ACCOUNTS, bill_id, 800);
    await expect(decide(ACCOUNTS, paid.id, "cancelled")).rejects.toThrow(/check constraint/);
    expect((await decide(ACCOUNTS, paid.id, "cancelled", "Paid twice by mistake"))[0].status).toBe("cancelled");
    await expect(
      db.asUser(ACCOUNTS, (tx) => tx.query("update public.bill_payments set amount = 1 where id = $1", [paid.id])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("delete from public.bill_payments where id = $1", [paid.id])),
    ).rejects.toThrow(/permission denied/);
  });

  it("cancels a bill only when nothing is paid or waiting", async () => {
    const { bill_id } = await recordBill(ACCOUNTS, { billNumber: "INV-500", amount: 600 });
    const paid = await pay(ACCOUNTS, bill_id, 600);
    const cancel = () =>
      db.asUser(ACCOUNTS, (tx) =>
        tx.query("update public.bills set status = 'cancelled', cancel_reason = 'Wrong vendor' where id = $1", [bill_id]),
      );
    await expect(cancel()).rejects.toThrow(/Cancel the payments first/);
    await decide(ACCOUNTS, paid.id, "cancelled", "Wrong vendor");
    await cancel();
    await expect(pay(ACCOUNTS, bill_id, 100)).rejects.toThrow(/cancelled/);
  });
});

describe("the accounts inbox", () => {
  const send = (email: string, photo: string) =>
    db.asUser(email, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.bill_submissions (facility_id, photo_path, note, amount)
         values ('kagal', $1, 'Vegetables, paid from the cash box', 450) returning id`,
        [photo],
      );
      return rows[0].id;
    });

  it("lets staff send a bill photo and see only their own", async () => {
    const id = await send(STAFF, PHOTO);
    const mine = await db.asUser(STAFF, (tx) => tx.query("select id from public.bill_submissions"));
    expect(mine.rows).toEqual([{ id }]);
    await expect(db.asAnon((tx) => tx.query("select id from public.bill_submissions"))).rejects.toThrow(
      /permission denied/,
    );
    const all = await db.asUser(ACCOUNTS, (tx) => tx.query("select id from public.bill_submissions"));
    expect(all.rows).toContainEqual({ id });
  });

  it("records a sent photo as a bill once, keeping its photo", async () => {
    const photo = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f.jpg";
    const id = await send(STAFF, photo);
    const { bill_id } = await recordBill(ACCOUNTS, { billNumber: "VEG-1", amount: 450, submission: id, paidOn: "2026-12-07" });
    const bill = await db.asServer((tx) => tx.query("select photo_path from public.bills where id = $1", [bill_id]));
    expect(bill.rows).toEqual([{ photo_path: photo }]);
    const sent = await db.asServer((tx) =>
      tx.query("select status, bill_id from public.bill_submissions where id = $1", [id]),
    );
    expect(sent.rows).toEqual([{ status: "recorded", bill_id }]);
    await expect(recordBill(ACCOUNTS, { billNumber: "VEG-2", submission: id })).rejects.toThrow(/already dealt with/);
  });

  it("lets only accounts staff mark a sent photo as not needed", async () => {
    const id = await send(STAFF, "2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a.jpg");
    const close = (email: string) =>
      db.asUser(email, (tx) =>
        tx.query(
          "update public.bill_submissions set status = 'not_needed', close_reason = 'Sent twice' where id = $1 returning id",
          [id],
        ),
      );
    expect((await close(STAFF)).rows).toEqual([]);
    expect((await close(ACCOUNTS)).rows).toEqual([{ id }]);
    await expect(close(ACCOUNTS)).rejects.toThrow(/already dealt with/);
  });

  it("keeps bill photos private to accounts staff", async () => {
    await db.asUser(STAFF, (tx) =>
      tx.query("insert into storage.objects (bucket_id, name) values ('bills', $1)", ["3e4f5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b.jpg"]),
    );
    const staffSees = await db.asUser(STAFF, (tx) => tx.query("select name from storage.objects where bucket_id = 'bills'"));
    expect(staffSees.rows).toEqual([]);
    const accountsSee = await db.asUser(ACCOUNTS, (tx) =>
      tx.query("select name from storage.objects where bucket_id = 'bills'"),
    );
    expect(accountsSee.rows).toHaveLength(1);
    await expect(
      db.asAnon((tx) => tx.query("insert into storage.objects (bucket_id, name) values ('bills', 'x.jpg')")),
    ).rejects.toThrow(/permission denied|row-level security/);
  });
});

describe("the cash book and change log", () => {
  it("takes paid bills out of the account, but not waiting or cancelled ones", async () => {
    const book = await db.asUser(ACCOUNTS, async (tx) => {
      const { rows } = await tx.query<{ book: { lines: { amount: number; source: string; party: string }[] } }>(
        "select public.cash_book($1, '2026-12-01', '2026-12-31') as book",
        [bank],
      );
      return rows[0].book.lines.filter((l) => l.source === "bill_payment").map((l) => l.amount);
    });
    // INV-200 paid 3000 + 2000, INV-301 approved 12000, INV-300 9000; the rejected and cancelled ones are left out.
    expect(book.sort((a, b) => a - b)).toEqual([-12000, -9000, -3000, -2000]);
  });

  it("logs bills without the vendor or what was bought", async () => {
    const entries = await db.asServer((tx) =>
      tx.query<{ details: Record<string, unknown> }>(
        "select details from public.change_log where table_name = 'bills' and action = 'added' limit 1",
      ),
    );
    expect(entries.rows[0].details.amount).toBeDefined();
    expect(entries.rows[0].details.vendor).toBeUndefined();
    expect(entries.rows[0].details.description).toBeUndefined();
  });
});
