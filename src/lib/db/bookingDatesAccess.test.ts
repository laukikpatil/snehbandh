import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Changing a booking's dates (supabase/migrations/*_booking_date_changes.sql).

let db: TestDatabase;
let bed = "";
let roomCount = 300;

const SUPER = "super@example.org";
const STAFF = "staff@example.org";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer((tx) =>
    tx.query(
      `insert into public.staff (email, name, role) values ($1, 'Super Admin', 'super_admin'), ($2, 'Staff Member', 'staff')`,
      [SUPER, STAFF],
    ),
  );
  await db.asUser(SUPER, (tx) =>
    tx.query("insert into public.room_types (facility_id, name) values ('kagal', 'Single room')"),
  );
}, 30_000);

afterAll(() => db.close());

/** A fresh one-bed room, so tests never clash with each other. */
const newBed = () =>
  db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>("select id from public.room_types limit 1");
    const room = await tx.query<{ id: string }>("select public.save_room(null, $1, $2, 1) as id", [
      type.rows[0].id,
      String(roomCount++),
    ]);
    const beds = await tx.query<{ id: string }>("select id from public.beds where room_id = $1", [room.rows[0].id]);
    return beds.rows[0].id;
  });

/** A booking from `from` to `to` days after today in India (to = null: open long stay). */
const book = (bedId: string, from: number, to: number | null) =>
  db.asUser(STAFF, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
       values ('kagal', $1, 'Kamala Deshpande', '98765 43210', $2,
               public.today_in_india() + $3::int, public.today_in_india() + $4::int)
       returning id`,
      [bedId, to === null ? "long" : "short", from, to],
    );
    return rows[0].id;
  });

const change = (id: string, set: string) =>
  db.asUser(STAFF, (tx) => tx.query(`update public.bookings set ${set} where id = $1 returning id`, [id]));

const dates = (id: string) =>
  db.asServer(async (tx) => {
    const { rows } = await tx.query<{ arrival: number; departure: number | null; stay_length: string }>(
      `select arrival - public.today_in_india() as arrival, departure - public.today_in_india() as departure, stay_length
       from public.bookings where id = $1`,
      [id],
    );
    return rows[0];
  });

describe("changing a reserved booking's dates", () => {
  it("staff can move the arrival and departure, and make it a long stay", async () => {
    bed = await newBed();
    const id = await book(bed, 5, 8);
    await change(id, "arrival = public.today_in_india() + 2, departure = public.today_in_india() + 4");
    expect(await dates(id)).toEqual({ arrival: 2, departure: 4, stay_length: "short" });
    await change(id, "stay_length = 'long', departure = null");
    expect(await dates(id)).toEqual({ arrival: 2, departure: null, stay_length: "long" });
  });

  it("an arrival can be moved to today for a guest who came early, but not into the past", async () => {
    const id = await book(await newBed(), 3, 6);
    await change(id, "arrival = public.today_in_india()");
    expect((await dates(id)).arrival).toBe(0);
    await expect(change(id, "arrival = public.today_in_india() - 1")).rejects.toMatchObject({ hint: "past_date" });
  });

  it("refuses dates that clash with another booking for the same bed", async () => {
    const shared = await newBed();
    await book(shared, 10, 12);
    const id = await book(shared, 2, 4);
    await expect(change(id, "departure = public.today_in_india() + 11")).rejects.toMatchObject({ code: "23P01" });
    expect(await dates(id)).toEqual({ arrival: 2, departure: 4, stay_length: "short" });
  });

  it("people who are not staff cannot change dates", async () => {
    const id = await book(await newBed(), 2, 4);
    const result = await db.asUser("stranger@example.org", (tx) =>
      tx.query("update public.bookings set departure = departure + 1 where id = $1 returning id", [id]),
    );
    expect(result.rows).toEqual([]);
    await expect(
      db.asAnon((tx) => tx.query("update public.bookings set departure = departure + 1 where id = $1", [id])),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("changing a staying guest's dates", () => {
  it("only the departure can change, and it must be after today", async () => {
    const id = await book(await newBed(), 0, 3);
    await change(id, "status = 'checked_in'");
    await change(id, "departure = public.today_in_india() + 7");
    expect((await dates(id)).departure).toBe(7);
    await expect(change(id, "departure = public.today_in_india()")).rejects.toMatchObject({ hint: "past_date" });
    await expect(change(id, "arrival = public.today_in_india() + 1")).rejects.toMatchObject({ hint: "stage" });
  });

  it("checking out still ends the stay today", async () => {
    const id = await book(await newBed(), 0, 5);
    await change(id, "status = 'checked_in'");
    await db.asUser(STAFF, (tx) => tx.query("select public.check_out($1, public.today_in_india())", [id]));
    expect((await dates(id)).departure).toBe(1);
  });
});

describe("finished bookings", () => {
  it("keep their dates", async () => {
    const id = await book(await newBed(), 2, 4);
    await change(id, "status = 'cancelled'");
    await expect(change(id, "departure = public.today_in_india() + 6")).rejects.toMatchObject({ hint: "stage" });
  });
});
