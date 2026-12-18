import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Monthly reports (supabase/migrations/*_reports.sql): only super admins can
// read them, and the totals follow the rules in the plan: cancelled bookings
// and receipts are left out, stays are split at the month's end, beds out of
// use are not available, and days are counted in India time.

let db: TestDatabase;

const SUPER = "super@example.org";
const STAFF = "staff@example.org";

type Month = Record<string, number | string>;
type Report = { months: Month[]; active_volunteers: number };

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer(async (tx) => {
    await tx.query(
      `insert into public.staff (email, name, role) values ($1, 'Super Admin', 'super_admin'), ($2, 'Staff Member', 'staff')`,
      [SUPER, STAFF],
    );
    const enquiry = (createdAt: string) =>
      tx
        .query<{ id: string }>(
          `insert into public.enquiries (facility_id, created_at, name, phone, stay_for, stay_length, room_type, consent_at, consent_text)
           values ('kagal', $1, 'Asha Kulkarni', '98765 43210', 'relative', 'long', 'notSure', now(), 'I agree to be contacted.')
           returning id`,
          [createdAt],
        )
        .then((r) => r.rows[0].id);
    const booked = await enquiry("2026-11-03T10:00:00+05:30");
    await enquiry("2026-11-25T10:00:00+05:30");
    // 1:30 am on 1 December in India: a December enquiry, not November.
    await enquiry("2026-11-30T20:00:00Z");
    await tx.query(
      `insert into public.visit_requests (facility_id, created_at, name, phone, visit_date, time_of_day, visitors, consent_at, consent_text)
       values ('kagal', '2026-11-08T09:00:00+05:30', 'Ravi Patil', '91234 56789', '2026-11-12', 'morning', 2, now(), 'I agree to be contacted.')`,
    );
    await tx.query(
      `insert into public.volunteers (facility_id, created_at, name, phone, help_with, availability, consent_at, consent_text, status)
       values ('kagal', '2026-11-10T09:00:00+05:30', 'Rohan Kulkarni', '98765 11111', '{outings}', 'Saturdays', now(), 'I agree to be contacted.', 'active'),
              ('kagal', '2026-10-10T09:00:00+05:30', 'Meera Shah', '98765 22222', '{events}', 'Sundays', now(), 'I agree to be contacted.', 'new')`,
    );
    await tx.query(
      `insert into public.events (facility_id, title, event_date, place, description, cancelled)
       values ('kagal', 'Health camp', '2026-11-14', 'Main hall', 'Free check-ups.', false),
              ('kagal', 'Picnic', '2026-11-20', 'Garden', 'Lunch outdoors.', true)`,
    );
    (globalThis as { bookedEnquiry?: string }).bookedEnquiry = booked;
  });

  await db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>(
      "insert into public.room_types (facility_id, name) values ('kagal', 'Twin room') returning id",
    );
    const room = await tx.query<{ id: string }>("select public.save_room(null, $1, '101', 2) as id", [type.rows[0].id]);
    const closed = await tx.query<{ id: string }>("select public.save_room(null, $1, '102', 1) as id", [type.rows[0].id]);
    await tx.query("update public.rooms set status = 'maintenance' where id = $1", [closed.rows[0].id]);
    const beds = await tx.query<{ id: string }>("select id from public.beds where room_id = $1 order by label", [
      room.rows[0].id,
    ]);
    const [bed1, bed2] = beds.rows.map((b) => b.id);
    const book = (bed: string, length: string, arrival: string, departure: string | null, enquiry: string | null = null) =>
      tx
        .query<{ id: string }>(
          `insert into public.bookings (facility_id, bed_id, enquiry_id, guest_name, guest_phone, stay_length, arrival, departure)
           values ('kagal', $1, $2, 'Kamala Deshpande', '98765 43210', $3, $4, $5) returning id`,
          [bed, enquiry, length, arrival, departure],
        )
        .then((r) => r.rows[0].id);
    // 4 nights in October and 4 in November.
    const shortStay = await book(bed1, "short", "2026-10-28", "2026-11-05");
    // Open-ended long stay from 20 November: 11 nights in November.
    await book(bed2, "long", "2026-11-20", null, (globalThis as { bookedEnquiry?: string }).bookedEnquiry ?? null);
    const cancelled = await book(bed1, "short", "2026-11-10", "2026-11-15");
    await tx.query("update public.bookings set status = 'cancelled' where id = $1", [cancelled]);

    const pay = (amount: number, method: string, paidOn: string) =>
      tx
        .query<{ id: string }>(
          `insert into public.payments (facility_id, booking_id, amount, method, paid_on, payer_name)
           values ('kagal', $1, $2, $3, $4, 'Anil Deshpande') returning id`,
          [shortStay, amount, method, paidOn],
        )
        .then((r) => r.rows[0].id);
    await pay(1000, "upi", "2026-10-30");
    await pay(5000, "cash", "2026-11-02");
    await pay(3000, "upi", "2026-11-03");
    const wrong = await pay(2000, "bank", "2026-11-04");
    await tx.query("update public.payments set status = 'cancelled', cancel_reason = 'Wrong amount typed' where id = $1", [
      wrong,
    ]);
  });
}, 30_000);

afterAll(() => db.close());

const report = (email: string, month = "2026-11-01") =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ r: Report }>("select public.monthly_report('kagal', $1) as r", [month]);
    return rows[0].r;
  });

describe("monthly reports", () => {
  it("covers the 12 months ending with the chosen month, oldest first", async () => {
    const r = await report(SUPER);
    expect(r.months.map((m) => m.month)).toEqual([
      "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05",
      "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11",
    ]);
  });

  it("adds up a month's nights, money, enquiries, volunteers and events", async () => {
    const r = await report(SUPER);
    expect(r.months[11]).toEqual({
      month: "2026-11",
      // Two beds in use (the room under maintenance is left out) for 30 nights.
      nights_available: 60,
      nights_short: 4,
      nights_long: 11,
      money_cash: 5000,
      money_upi: 3000,
      money_bank: 0,
      money_online: 0,
      enquiries: 2,
      enquiries_booked: 1,
      visits: 1,
      volunteers_new: 1,
      events_held: 1,
    });
    expect(r.months[10]).toMatchObject({
      month: "2026-10",
      nights_available: 62,
      nights_short: 4,
      nights_long: 0,
      money_upi: 1000,
      enquiries: 0,
      volunteers_new: 1,
    });
    expect(r.active_volunteers).toBe(1);
  });

  it("counts by India time and keeps open long stays running", async () => {
    const r = await report(SUPER, "2026-12-01");
    const december = r.months[11];
    expect(december).toMatchObject({ month: "2026-12", enquiries: 1, nights_long: 31, nights_short: 0 });
  });

  it("contains no names or phone numbers", async () => {
    const text = JSON.stringify(await report(SUPER));
    for (const personal of ["Kulkarni", "Deshpande", "Patil", "98765", "91234"]) expect(text).not.toContain(personal);
  });

  it("refuses staff who are not super admins, and visitors", async () => {
    await expect(report(STAFF)).rejects.toThrow(/Only super admins/);
    await expect(
      db.asAnon((tx) => tx.query("select public.monthly_report('kagal', '2026-11-01')")),
    ).rejects.toThrow(/permission denied/);
  });
});
