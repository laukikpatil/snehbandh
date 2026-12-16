import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Event rules enforced by the database (supabase/migrations/*_events.sql):
// visitors read shown events, only active staff change them, nothing is
// deleted, changes are logged, and an event can have a photograph.

let db: TestDatabase;

const STAFF = "staff@example.org";
const STRANGER = "stranger@example.org";
const PHOTO = "1c7a3c2e-4f1d-4c8a-9e2b-1a2b3c4d5e6f.jpg";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer((tx) =>
    tx.query(`insert into public.staff (email, name, role) values ($1, 'Staff Member', 'staff')`, [STAFF]),
  );
}, 30_000);

afterAll(() => db.close());

const addEvent = (email: string, extra = "", values = "") =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.events (facility_id, title, event_date, place, description${extra})
       values ('kagal', 'Diwali celebration', date '2026-11-08', 'Main hall', 'Lamps, sweets and music.'${values}) returning id`,
    );
    return rows[0].id;
  });

describe("events", () => {
  it("lets staff add, change and hide events; visitors see only shown ones; changes are logged", async () => {
    const id = await addEvent(STAFF, ", start_time, end_time", ", '17:00', '19:30'");
    await db.asUser(STAFF, (tx) => tx.query("update public.events set cancelled = true where id = $1", [id]));
    const seen = await db.asAnon((tx) =>
      tx.query<{ title: string; cancelled: boolean }>("select title, cancelled from public.events where id = $1", [id]),
    );
    expect(seen.rows).toEqual([{ title: "Diwali celebration", cancelled: true }]);

    await db.asUser(STAFF, (tx) => tx.query("update public.events set active = false where id = $1", [id]));
    const hidden = await db.asAnon((tx) => tx.query("select id from public.events where id = $1", [id]));
    expect(hidden.rows).toEqual([]);
    const staffSee = await db.asUser(STAFF, (tx) => tx.query("select id from public.events where id = $1", [id]));
    expect(staffSee.rows).toHaveLength(1);

    const log = await db.asServer((tx) =>
      tx.query<{ action: string }>(
        "select action from public.change_log where table_name = 'events' and record_id = $1 order by changed_at",
        [id],
      ),
    );
    expect(log.rows.map((r) => r.action)).toEqual(["added", "changed", "changed"]);
  });

  it("refuses visitors, people not on the staff list, deleting, and impossible times", async () => {
    await expect(db.asAnon((tx) => tx.query("insert into public.events (facility_id, title, event_date, place, description) values ('kagal', 'Yoga', current_date, 'Garden', 'Gentle yoga.')"))).rejects.toThrow(/permission denied/);
    await expect(addEvent(STRANGER)).rejects.toThrow(/row-level security/);
    const id = await addEvent(STAFF);
    await expect(db.asUser(STAFF, (tx) => tx.query("delete from public.events where id = $1", [id]))).rejects.toThrow(/permission denied/);
    await expect(addEvent(STAFF, ", start_time, end_time", ", '18:00', '17:00'")).rejects.toThrow(/check/);
    await expect(addEvent(STAFF, ", end_time", ", '17:00'")).rejects.toThrow(/check/);
  });

  it("takes a photograph for an event, and none without one", async () => {
    const id = await addEvent(STAFF);
    await db.asUser(STAFF, (tx) =>
      tx.query(
        "insert into public.photos (facility_id, path, place, event_id, alt_text) values ('kagal', $1, 'event', $2, 'Lamps in the hall')",
        [PHOTO, id],
      ),
    );
    const seen = await db.asAnon((tx) => tx.query<{ event_id: string }>("select event_id from public.photos where path = $1", [PHOTO]));
    expect(seen.rows).toEqual([{ event_id: id }]);
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          "insert into public.photos (facility_id, path, place, alt_text) values ('kagal', '2c7a3c2e-4f1d-4c8a-9e2b-1a2b3c4d5e6f.jpg', 'event', 'No event')",
        ),
      ),
    ).rejects.toThrow(/check/);
  });
});
