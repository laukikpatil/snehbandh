import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Booking rules enforced by the database (supabase/migrations/*_bookings.sql):
// no double booking, one stage at a time, staff only, personal details kept
// out of the change log.

let db: TestDatabase;
let bedA = "";
let bedB = "";
let maintenanceBed = "";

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
  [bedA, bedB, maintenanceBed] = await db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>(
      "insert into public.room_types (facility_id, name) values ('kagal', 'Twin room') returning id",
    );
    const twin = await tx.query<{ id: string }>("select public.save_room(null, $1, '101', 2) as id", [type.rows[0].id]);
    const other = await tx.query<{ id: string }>("select public.save_room(null, $1, '102', 1) as id", [type.rows[0].id]);
    await tx.query("update public.rooms set status = 'maintenance' where id = $1", [other.rows[0].id]);
    const beds = await tx.query<{ id: string; room_id: string }>(
      "select id, room_id from public.beds order by room_id = $1 desc, label",
      [twin.rows[0].id],
    );
    return beds.rows.map((b) => b.id);
  });
}, 30_000);

afterAll(() => db.close());

type Booking = { bed: string; arrival: string; departure: string | null; length?: "short" | "long" };

const book = (email: string, { bed, arrival, departure, length = "short" }: Booking) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
       values ('kagal', $1, 'Kamala Deshpande', '98765 43210', $2, $3, $4) returning id`,
      [bed, length, arrival, departure],
    );
    return rows[0].id;
  });

// A fresh room, so a test's bookings never clash with others'. Returns
// its last bed.
let roomCount = 200;
const newRoom = (beds = 1) =>
  db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>("select id from public.room_types limit 1");
    const room = await tx.query<{ id: string }>("select public.save_room(null, $1, $2, $3) as id", [
      type.rows[0].id,
      String(roomCount++),
      beds,
    ]);
    const bed = await tx.query<{ id: string }>(
      "select id from public.beds where room_id = $1 order by label desc limit 1",
      [room.rows[0].id],
    );
    return { roomId: room.rows[0].id, typeId: type.rows[0].id, bedId: bed.rows[0].id };
  });

// Takes a test's own room out of use afterwards, so later tests that list
// free beds see only the shared rooms.
const retire = (roomId: string, typeId: string) =>
  db.asUser(SUPER, (tx) =>
    tx.query("select public.save_room(id, $2, label, 1, false) from public.rooms where id = $1", [roomId, typeId]),
  );

const setStatus = (id: string, status: string) =>
  db.asUser(STAFF, (tx) => tx.query("update public.bookings set status = $2 where id = $1", [id, status]));

describe("no double booking", () => {
  it("refuses a second booking for the same bed on any shared night", async () => {
    await book(STAFF, { bed: bedA, arrival: "2027-01-10", departure: "2027-01-15" });
    await expect(book(STAFF, { bed: bedA, arrival: "2027-01-14", departure: "2027-01-16" })).rejects.toThrow(
      /bookings_no_double_booking/,
    );
    await expect(book(STAFF, { bed: bedA, arrival: "2027-01-01", departure: null, length: "long" })).rejects.toThrow(
      /bookings_no_double_booking/,
    );
  });

  it("allows the next guest to arrive on the day the last one leaves, and another bed in the same room", async () => {
    await book(STAFF, { bed: bedA, arrival: "2027-01-15", departure: "2027-01-17" });
    await book(STAFF, { bed: bedB, arrival: "2027-01-10", departure: "2027-01-15" });
  });

  it("frees the bed when a booking is cancelled", async () => {
    const id = await book(STAFF, { bed: bedB, arrival: "2027-02-01", departure: "2027-02-05" });
    await expect(book(STAFF, { bed: bedB, arrival: "2027-02-03", departure: "2027-02-04" })).rejects.toThrow();
    await setStatus(id, "cancelled");
    await book(STAFF, { bed: bedB, arrival: "2027-02-03", departure: "2027-02-04" });
  });

  it("refuses beds in a room under maintenance", async () => {
    await expect(book(STAFF, { bed: maintenanceBed, arrival: "2027-03-01", departure: "2027-03-02" })).rejects.toThrow(
      /cannot be booked/,
    );
  });

  it("refuses impossible dates, and a short stay without a departure day", async () => {
    await expect(book(STAFF, { bed: bedA, arrival: "2027-04-05", departure: "2027-04-05" })).rejects.toThrow(/check/);
    await expect(book(STAFF, { bed: bedA, arrival: "2027-04-05", departure: null })).rejects.toThrow(/check/);
  });
});

describe("stages", () => {
  it("goes reserved, checked in, checked out, and never backwards", async () => {
    // A stay that has already begun, so checking in is allowed today.
    const id = await book(STAFF, { bed: bedA, arrival: "2026-05-01", departure: "2026-05-10" });
    await expect(setStatus(id, "checked_out")).rejects.toThrow(/cannot go from reserved to checked_out/);
    await setStatus(id, "checked_in");
    await expect(setStatus(id, "cancelled")).rejects.toThrow(/cannot go/);
    await expect(
      db.asUser(STAFF, (tx) => tx.query("update public.bookings set departure = null where id = $1", [id])),
    ).rejects.toThrow(/check/);
  });

  it("checking out early frees the bed from that day; a long stay gets its departure day", async () => {
    const { roomId, typeId, bedId } = await newRoom();
    const id = await book(STAFF, { bed: bedId, arrival: "2026-06-01", departure: null, length: "long" });
    await setStatus(id, "checked_in");
    await db.asUser(STAFF, (tx) => tx.query("select public.check_out($1, '2026-06-20')", [id]));
    const row = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ status: string; departure: string }>(
        "select status, departure::text from public.bookings where id = $1",
        [id],
      );
      return rows[0];
    });
    expect(row).toEqual({ status: "checked_out", departure: "2026-06-20" });
    await book(STAFF, { bed: bedId, arrival: "2026-06-20", departure: "2026-06-25" });
    await retire(roomId, typeId);
  });

  it("checks a guest in only from their arrival day", async () => {
    const id = await book(STAFF, { bed: bedA, arrival: "2099-01-01", departure: "2099-01-05" });
    await expect(setStatus(id, "checked_in")).rejects.toThrow(/from their arrival day/);
    await setStatus(id, "cancelled");
  });
});

describe("beds and rooms with guests booked", () => {
  it("cannot be taken out of use or put under maintenance until the booking is moved or ended", async () => {
    const { roomId: room_id, typeId: room_type_id, bedId } = await newRoom(2);
    const id = await book(STAFF, { bed: bedId, arrival: "2099-03-01", departure: "2099-03-05" });

    await expect(
      db.asUser(SUPER, (tx) => tx.query("select public.save_room($1, $2, 'Spare', 1)", [room_id, room_type_id])),
    ).rejects.toThrow(/has a guest booked/);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("select public.save_room($1, $2, 'Spare', 2, false)", [room_id, room_type_id])),
    ).rejects.toThrow(/has a guest booked/);
    await expect(
      db.asUser(STAFF, (tx) => tx.query("update public.rooms set status = 'maintenance' where id = $1", [room_id])),
    ).rejects.toThrow(/has a guest booked/);

    await setStatus(id, "cancelled");
    await db.asUser(STAFF, (tx) => tx.query("update public.rooms set status = 'maintenance' where id = $1", [room_id]));
    await db.asUser(STAFF, (tx) => tx.query("update public.rooms set status = 'available' where id = $1", [room_id]));
    await retire(room_id, room_type_id);
  });
});

describe("free beds", () => {
  it("lists only beds with every night free, in usable rooms", async () => {
    const free = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ room_label: string; bed_label: string }>(
        "select room_label, bed_label from public.free_beds('kagal', '2027-01-12', '2027-01-13')",
      );
      return rows.map((r) => `${r.room_label}${r.bed_label}`);
    });
    expect(free).toEqual([]);
    const later = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ room_label: string; bed_label: string }>(
        "select room_label, bed_label from public.free_beds('kagal', '2027-01-16', '2027-01-18')",
      );
      return rows.map((r) => `${r.room_label}${r.bed_label}`);
    });
    expect(later).toEqual(["101B"]);
  });
});

describe("who may do what", () => {
  it("strangers and the public can neither see nor add bookings", async () => {
    const seen = await db.asUser(STRANGER, async (tx) => (await tx.query("select id from public.bookings")).rows);
    expect(seen).toEqual([]);
    await expect(book(STRANGER, { bed: bedA, arrival: "2027-08-01", departure: "2027-08-02" })).rejects.toThrow(
      /row-level security/,
    );
    await expect(db.asAnon((tx) => tx.query("select id from public.bookings"))).rejects.toThrow(/permission denied/);
  });

  it("nobody can delete a booking or forge who made it", async () => {
    await expect(db.asUser(SUPER, (tx) => tx.query("delete from public.bookings"))).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure, created_by)
           values ('kagal', $1, 'X Y', '98765 43210', 'short', '2027-09-01', '2027-09-02', $2)`,
          [bedA, SUPER],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("logs who booked, but never the guest's name or phone", async () => {
    const id = await book(STAFF, { bed: bedA, arrival: "2027-10-01", departure: "2027-10-03" });
    const log = await db.asUser(SUPER, async (tx) => {
      const { rows } = await tx.query<{ changed_by: string; details: Record<string, unknown> }>(
        "select changed_by, details from public.change_log where table_name = 'bookings' and record_id = $1",
        [id],
      );
      return rows;
    });
    expect(log).toHaveLength(1);
    expect(log[0].changed_by).toBe(STAFF);
    expect(log[0].details).toMatchObject({ arrival: "2027-10-01", status: "reserved" });
    expect(JSON.stringify(log[0].details)).not.toMatch(/Kamala|98765/);
  });
});
