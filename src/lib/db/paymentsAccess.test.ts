import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Payment and receipt rules enforced by the database
// (supabase/migrations/*_payments.sql): numbered receipts per financial year,
// never edited, cancelled only by super admins, staff only, and no personal
// details in the change log.

let db: TestDatabase;
let booking = "";

const SUPER = "super@example.org";
const STAFF = "staff@example.org";
const STRANGER = "stranger@example.org";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer((tx) =>
    tx.query(
      `insert into public.staff (email, name, role) values ($1, 'Super Admin', 'super_admin'), ($2, 'Staff Member', 'staff')`,
      [SUPER, STAFF],
    ),
  );
  booking = await db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>(
      "insert into public.room_types (facility_id, name) values ('kagal', 'Single room') returning id",
    );
    const room = await tx.query<{ id: string }>("select public.save_room(null, $1, '101', 1) as id", [type.rows[0].id]);
    const bed = await tx.query<{ id: string }>("select id from public.beds where room_id = $1", [room.rows[0].id]);
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
       values ('kagal', $1, 'Kamala Deshpande', '98765 43210', 'short', '2026-12-10', '2026-12-20') returning id`,
      [bed.rows[0].id],
    );
    return rows[0].id;
  });
}, 30_000);

afterAll(() => db.close());

type Receipt = { id: string; receipt_number: string; financial_year: string; status: string };

const pay = (email: string, amount = 12500, paidOn = "2026-12-12") =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<Receipt>(
      `insert into public.payments (facility_id, booking_id, amount, method, reference, paid_on, payer_name)
       values ('kagal', $1, $2, 'upi', 'UPI 123456789012', $3, 'Anil Deshpande')
       returning id, receipt_number, financial_year, status`,
      [booking, amount, paidOn],
    );
    return rows[0];
  });

const cancel = (email: string, id: string, reason: string | null = "Wrong amount typed") =>
  db.asUser(email, (tx) =>
    tx.query("update public.payments set status = 'cancelled', cancel_reason = $2 where id = $1", [id, reason]),
  );

describe("receipt numbers", () => {
  it("works out the financial year from April to March", async () => {
    const years = await db.asServer((tx) =>
      tx.query<{ a: string; b: string; c: string }>(
        "select public.financial_year('2027-03-31') a, public.financial_year('2027-04-01') b, public.financial_year('2099-12-31') c",
      ),
    );
    expect(years.rows[0]).toEqual({ a: "2026-27", b: "2027-28", c: "2099-00" });
  });

  it("numbers receipts one after another within the financial year", async () => {
    const first = await pay(STAFF);
    const second = await pay(SUPER, 8000);
    expect(first.receipt_number).toMatch(new RegExp(`^SB/${first.financial_year}/\\d{4}$`));
    const n = (r: Receipt) => Number(r.receipt_number.slice(-4));
    expect(n(second)).toBe(n(first) + 1);
    expect(first.status).toBe("issued");
  });

  it("does not let staff choose the receipt number", async () => {
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          `insert into public.payments (facility_id, booking_id, amount, method, paid_on, payer_name, receipt_number)
           values ('kagal', $1, 100, 'cash', '2026-12-12', 'Anil Deshpande', 'SB/2026-27/9999')`,
          [booking],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("refuses a zero amount, a payment dated in the future and an unknown booking", async () => {
    await expect(pay(STAFF, 0)).rejects.toThrow(/check/);
    await expect(pay(STAFF, 500, "2099-01-01")).rejects.toThrow(/check/);
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          `insert into public.payments (facility_id, booking_id, amount, method, paid_on, payer_name)
           values ('kagal', gen_random_uuid(), 100, 'cash', '2026-12-12', 'Anil Deshpande')`,
        ),
      ),
    ).rejects.toThrow(/Booking not found/);
  });
});

describe("an issued receipt is never edited", () => {
  it("refuses changing the amount, even for a super admin", async () => {
    const receipt = await pay(STAFF);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("update public.payments set amount = 1 where id = $1", [receipt.id])),
    ).rejects.toThrow(/permission denied/);
  });

  it("lets a super admin cancel it once, with a reason", async () => {
    const receipt = await pay(STAFF);
    await expect(cancel(SUPER, receipt.id, null)).rejects.toThrow(/check/);
    await cancel(SUPER, receipt.id);
    await expect(cancel(SUPER, receipt.id, "Again")).rejects.toThrow(/only cancelled/);
    const after = await db.asUser(STAFF, (tx) =>
      tx.query<{ status: string; cancel_reason: string }>("select status, cancel_reason from public.payments where id = $1", [receipt.id]),
    );
    expect(after.rows[0]).toEqual({ status: "cancelled", cancel_reason: "Wrong amount typed" });
  });

  it("does not let staff cancel a receipt", async () => {
    const receipt = await pay(STAFF);
    const result = await cancel(STAFF, receipt.id);
    expect(result.affectedRows).toBe(0);
  });

  it("never deletes a receipt", async () => {
    const receipt = await pay(STAFF);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("delete from public.payments where id = $1", [receipt.id])),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("who can see and record payments", () => {
  it("hides payments from visitors and from people not on the staff list", async () => {
    await pay(STAFF);
    await expect(db.asAnon((tx) => tx.query("select * from public.payments"))).rejects.toThrow(/permission denied/);
    const seen = await db.asUser(STRANGER, (tx) => tx.query("select * from public.payments"));
    expect(seen.rows).toHaveLength(0);
    await expect(pay(STRANGER)).rejects.toThrow(/row-level security/);
  });

  it("keeps the receipt counter out of everyone's reach", async () => {
    await expect(db.asUser(SUPER, (tx) => tx.query("select * from public.receipt_counters"))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("logs who recorded and cancelled a receipt without the payer's details", async () => {
    const receipt = await pay(STAFF);
    await cancel(SUPER, receipt.id, "Paid by Anil twice");
    const log = await db.asServer((tx) =>
      tx.query<{ changed_by: string; action: string; details: unknown }>(
        "select changed_by, action, details from public.change_log where table_name = 'payments' and record_id = $1 order by changed_at",
        [receipt.id],
      ),
    );
    expect(log.rows.map((r) => [r.changed_by, r.action])).toEqual([
      [STAFF, "added"],
      [SUPER, "changed"],
    ]);
    expect(JSON.stringify(log.rows)).not.toMatch(/Anil|123456789012/);
  });
});

describe("stays on receipts", () => {
  it("a receipt keeps the stay it was issued for, even if the guest leaves early", async () => {
    const receipt = await pay(STAFF);
    await db.asUser(STAFF, async (tx) => {
      await tx.query("update public.bookings set status = 'checked_in' where id = $1", [booking]);
      await tx.query("select public.check_out($1, '2026-12-14')", [booking]);
    });
    const stay = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query(
        "select stay_room, stay_bed, stay_arrival::text, stay_departure::text from public.payments where id = $1",
        [receipt.id],
      );
      return rows[0];
    });
    expect(stay).toEqual({ stay_room: "101", stay_bed: "A", stay_arrival: "2026-12-10", stay_departure: "2026-12-20" });
  });

  it("no payment can be recorded for a cancelled booking", async () => {
    const cancelled = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
         select 'kagal', bed_id, 'Sunita Patil', '98765 11111', 'short', '2099-01-01', '2099-01-05'
         from public.bookings where id = $1 returning id`,
        [booking],
      );
      await tx.query("update public.bookings set status = 'cancelled' where id = $1", [rows[0].id]);
      return rows[0].id;
    });
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          `insert into public.payments (facility_id, booking_id, amount, method, paid_on, payer_name)
           values ('kagal', $1, 500, 'cash', '2026-12-12', 'Sunita Patil')`,
          [cancelled],
        ),
      ),
    ).rejects.toThrow(/cancelled booking/);
  });
});
