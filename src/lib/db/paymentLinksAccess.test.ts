import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Razorpay payment link rules enforced by the database
// (supabase/migrations/*_payment_links.sql): staff create and cancel links;
// only Razorpay's confirmed message (through the server's secret key) marks
// one paid, and a message that arrives twice still gives one receipt.

let db: TestDatabase;
let bed = "";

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
  bed = await db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>(
      "insert into public.room_types (facility_id, name) values ('kagal', 'Single room') returning id",
    );
    const room = await tx.query<{ id: string }>("select public.save_room(null, $1, '101', 1) as id", [type.rows[0].id]);
    const beds = await tx.query<{ id: string }>("select id from public.beds where room_id = $1", [room.rows[0].id]);
    return beds.rows[0].id;
  });
}, 30_000);

afterAll(() => db.close());

let nextStart = 0;
const newBooking = () => {
  const start = new Date(Date.UTC(2027, 0, 1 + nextStart * 3)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(2027, 0, 3 + nextStart * 3)).toISOString().slice(0, 10);
  nextStart += 1;
  return db.asUser(STAFF, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
       values ('kagal', $1, 'Kamala Deshpande', '98765 43210', 'short', $2, $3) returning id`,
      [bed, start, end],
    );
    return rows[0].id;
  });
};

/** A link as staff make it: saved, then given Razorpay's id and address. */
async function openLink(booking: string, amount = 12500) {
  return db.asUser(STAFF, async (tx) => {
    const { rows } = await tx.query<{ id: string; status: string }>(
      "insert into public.payment_links (booking_id, amount, covers) values ($1, $2, 'December stay') returning id, status",
      [booking, amount],
    );
    expect(rows[0].status).toBe("creating");
    const plink = `plink_${rows[0].id.replace(/-/g, "").slice(0, 14)}`;
    await tx.query("update public.payment_links set status = 'created', razorpay_id = $2, short_url = $3 where id = $1", [
      rows[0].id,
      plink,
      `https://rzp.io/i/${plink.slice(6, 12)}`,
    ]);
    return { id: rows[0].id, plink };
  });
}

const paid = (id: string, plink: string, paise: number, reference = "pay_TEST123456") =>
  db.asServer(async (tx) => {
    const { rows } = await tx.query<{ r: string }>("select public.record_payment_link_paid($1, $2, $3, $4) as r", [
      id,
      plink,
      reference,
      paise,
    ]);
    return rows[0].r;
  });

const receiptsFor = (booking: string) =>
  db.asUser(SUPER, async (tx) => {
    const { rows } = await tx.query<{ method: string; amount: number; created_by: string; reference: string }>(
      "select method, amount, created_by, reference from public.payments where booking_id = $1",
      [booking],
    );
    return rows;
  });

describe("creating payment links", () => {
  it("lets staff create a link, and nobody else", async () => {
    const booking = await newBooking();
    await openLink(booking);
    await expect(
      db.asUser(STRANGER, (tx) =>
        tx.query("insert into public.payment_links (booking_id, amount) values ($1, 500)", [booking]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      db.asAnon((tx) => tx.query("insert into public.payment_links (booking_id, amount) values ($1, 500)", [booking])),
    ).rejects.toThrow(/permission denied/);
    const seen = await db.asUser(STRANGER, (tx) => tx.query("select id from public.payment_links"));
    expect(seen.rows).toHaveLength(0);
  });

  it("refuses a link for a cancelled booking", async () => {
    const booking = await newBooking();
    await db.asUser(STAFF, (tx) => tx.query("update public.bookings set status = 'cancelled' where id = $1", [booking]));
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query("insert into public.payment_links (booking_id, amount) values ($1, 500)", [booking]),
      ),
    ).rejects.toThrow(/cancelled booking/);
  });

  it("never lets staff mark a link paid or change its amount", async () => {
    const booking = await newBooking();
    const { id } = await openLink(booking);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("update public.payment_links set status = 'paid' where id = $1", [id])),
    ).rejects.toThrow(/can no longer be changed/);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("update public.payment_links set amount = 1 where id = $1", [id])),
    ).rejects.toThrow(/permission denied/);
  });

  it("does not let staff record an online payment by hand", async () => {
    const booking = await newBooking();
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          `insert into public.payments (facility_id, booking_id, amount, method, paid_on, payer_name)
           values ('kagal', $1, 100, 'online', '2026-12-12', 'Anil Deshpande')`,
          [booking],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("Razorpay's confirmed messages", () => {
  it("issues one receipt, however many times the message arrives", async () => {
    const booking = await newBooking();
    const { id, plink } = await openLink(booking, 12500);
    expect(await paid(id, plink, 1_250_000)).toBe("recorded");
    expect(await paid(id, plink, 1_250_000)).toBe("already_recorded");
    const receipts = await receiptsFor(booking);
    expect(receipts).toEqual([{ method: "online", amount: 12500, created_by: "razorpay", reference: "pay_TEST123456" }]);
    const link = await db.asUser(STAFF, (tx) =>
      tx.query<{ status: string }>("select status from public.payment_links where id = $1", [id]),
    );
    expect(link.rows[0].status).toBe("paid");
  });

  it("refuses a message for the wrong link or the wrong amount", async () => {
    const booking = await newBooking();
    const { id, plink } = await openLink(booking, 500);
    await expect(paid(id, "plink_SOMEONEELSE1", 50_000)).rejects.toThrow(/Unknown payment link/);
    await expect(paid(id, plink, 100)).rejects.toThrow(/does not match/);
    expect(await receiptsFor(booking)).toEqual([]);
  });

  it("can only be sent by the server, not by staff or the public", async () => {
    const booking = await newBooking();
    const { id, plink } = await openLink(booking, 500);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("select public.record_payment_link_paid($1, $2, 'pay_X', 50000)", [id, plink])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asAnon((tx) => tx.query("select public.record_payment_link_paid($1, $2, 'pay_X', 50000)", [id, plink])),
    ).rejects.toThrow(/permission denied/);
  });

  it("flags money that arrives after the booking was cancelled, with no receipt", async () => {
    const booking = await newBooking();
    const { id, plink } = await openLink(booking, 500);
    await db.asUser(STAFF, (tx) => tx.query("update public.bookings set status = 'cancelled' where id = $1", [booking]));
    expect(await paid(id, plink, 50_000)).toBe("needs_attention");
    expect(await paid(id, plink, 50_000)).toBe("already_recorded");
    expect(await receiptsFor(booking)).toEqual([]);
  });

  it("records an expired link, and logs changes without the link address", async () => {
    const booking = await newBooking();
    const { id, plink } = await openLink(booking, 500);
    const result = await db.asServer((tx) =>
      tx.query<{ r: string }>("select public.record_payment_link_closed($1, $2, 'expired') as r", [id, plink]),
    );
    expect(result.rows[0].r).toBe("recorded");
    const log = await db.asUser(SUPER, (tx) =>
      tx.query<{ details: Record<string, unknown>; changed_by: string }>(
        "select details, changed_by from public.change_log where record_id = $1 order by changed_at",
        [id],
      ),
    );
    expect(log.rows.at(-1)?.changed_by).toBe("razorpay");
    expect(JSON.stringify(log.rows)).not.toMatch(/rzp\.io/);
  });
});
