import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Enquiries and visit requests are removed a year after they arrive
// (supabase/migrations/*_enquiry_keeping_period.sql).

let db: TestDatabase;
let oldEnquiry = "";
let newEnquiry = "";
let oldVisit = "";
let newVisit = "";
let bookingId = "";

const SUPER = "super@example.org";

const addEnquiry = (tx: Parameters<Parameters<TestDatabase["asServer"]>[0]>[0], age: string, name: string) =>
  tx
    .query<{ id: string }>(
      `insert into public.enquiries (facility_id, created_at, name, phone, stay_for, stay_length, room_type, message, consent_at, consent_text)
       values ('kagal', now() - $1::interval, $2, '98765 43210', 'relative', 'long', 'notSure', 'For my mother', now(), 'I agree to be contacted.')
       returning id`,
      [age, name],
    )
    .then((r) => r.rows[0].id);

const addVisit = (tx: Parameters<Parameters<TestDatabase["asServer"]>[0]>[0], age: string, name: string) =>
  tx
    .query<{ id: string }>(
      `insert into public.visit_requests (facility_id, created_at, name, phone, visit_date, time_of_day, visitors, consent_at, consent_text)
       values ('kagal', now() - $1::interval, $2, '91234 56789', '2026-12-20', 'morning', 2, now(), 'I agree to be contacted.')
       returning id`,
      [age, name],
    )
    .then((r) => r.rows[0].id);

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer(async (tx) => {
    await tx.query(`insert into public.staff (email, name, role) values ($1, 'Super Admin', 'super_admin')`, [SUPER]);
    oldEnquiry = await addEnquiry(tx, "13 months", "Asha Kulkarni");
    newEnquiry = await addEnquiry(tx, "11 months", "Meena Shah");
    oldVisit = await addVisit(tx, "400 days", "Ravi Patil");
    newVisit = await addVisit(tx, "1 day", "Sunil Rao");
    await tx.query(
      `insert into public.inbox_notes (enquiry_id, body, written_by) values ($1, 'Called back, wants a twin room', $2)`,
      [oldEnquiry, SUPER],
    );
    await tx.query(
      `insert into public.inbox_notes (visit_request_id, body, written_by) values ($1, 'Came with his son', $2)`,
      [oldVisit, SUPER],
    );
  });
  bookingId = await db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>(
      "insert into public.room_types (facility_id, name) values ('kagal', 'Twin room') returning id",
    );
    const room = await tx.query<{ id: string }>("select public.save_room(null, $1, '101', 1) as id", [type.rows[0].id]);
    const bed = await tx.query<{ id: string }>("select id from public.beds where room_id = $1", [room.rows[0].id]);
    const booking = await tx.query<{ id: string }>(
      `insert into public.bookings (facility_id, bed_id, enquiry_id, guest_name, guest_phone, stay_length, arrival)
       values ('kagal', $1, $2, 'Asha Kulkarni', '98765 43210', 'long', current_date + 1)
       returning id`,
      [bed.rows[0].id, oldEnquiry],
    );
    return booking.rows[0].id;
  });
}, 30_000);

afterAll(() => db.close());

describe("removing enquiries and visit requests after a year", () => {
  it("only the server can run the removal", async () => {
    await expect(
      db.asUser(SUPER, (tx) => tx.query("select * from public.remove_old_enquiries()")),
    ).rejects.toThrow(/permission denied/);
    await expect(db.asAnon((tx) => tx.query("select * from public.remove_old_enquiries()"))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("removes those older than a year with their notes, keeps newer ones, and keeps the booking", async () => {
    const result = await db.asServer(async (tx) => {
      const { rows } = await tx.query<{ enquiries_removed: number; visit_requests_removed: number }>(
        "select * from public.remove_old_enquiries()",
      );
      return rows[0];
    });
    expect(result).toEqual({ enquiries_removed: 1, visit_requests_removed: 1 });

    const left = await db.asServer(async (tx) => ({
      enquiries: (await tx.query<{ id: string }>("select id from public.enquiries")).rows.map((r) => r.id),
      visits: (await tx.query<{ id: string }>("select id from public.visit_requests")).rows.map((r) => r.id),
      notes: (await tx.query<{ n: number }>("select count(*)::int as n from public.inbox_notes")).rows[0].n,
      booking: (
        await tx.query<{ enquiry_id: string | null; guest_name: string; guest_phone: string }>(
          "select enquiry_id, guest_name, guest_phone from public.bookings where id = $1",
          [bookingId],
        )
      ).rows[0],
    }));
    expect(left.enquiries).toEqual([newEnquiry]);
    expect(left.visits).toEqual([newVisit]);
    expect(left.notes).toBe(0);
    expect(left.booking).toEqual({ enquiry_id: null, guest_name: "Asha Kulkarni", guest_phone: "98765 43210" });
  });

  it("leaves a change-log line for each removal, with no personal details", async () => {
    const log = await db.asServer(async (tx) => {
      const { rows } = await tx.query<{ changed_by: string; table_name: string; record_id: string; details: unknown }>(
        "select changed_by, table_name, record_id, details from public.change_log where action = 'removed' order by table_name",
      );
      return rows;
    });
    expect(log).toEqual([
      { changed_by: "keeping-period", table_name: "enquiries", record_id: oldEnquiry, details: { reason: "keeping_period" } },
      { changed_by: "keeping-period", table_name: "visit_requests", record_id: oldVisit, details: { reason: "keeping_period" } },
    ]);
    const all = await db.asServer((tx) => tx.query("select * from public.change_log"));
    expect(JSON.stringify(all.rows)).not.toMatch(/Asha|Ravi|98765|91234|twin room|his son/);
  });

  it("does nothing more when run again", async () => {
    const again = await db.asServer(async (tx) => (await tx.query("select * from public.remove_old_enquiries()")).rows[0]);
    expect(again).toEqual({ enquiries_removed: 0, visit_requests_removed: 0 });
  });
});
