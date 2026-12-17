import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Volunteer sign-up rules enforced by the database
// (supabase/migrations/*_volunteers.sql): only the website's server adds a
// sign-up; staff read them, change the stage and add notes; nobody else sees
// them; the change log never copies personal details; and old sign-ups that
// are not active volunteers are removed after a year.

let db: TestDatabase;

const STAFF = "staff@example.org";
const STRANGER = "stranger@example.org";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer((tx) =>
    tx.query(`insert into public.staff (email, name, role) values ($1, 'Staff Member', 'staff')`, [STAFF]),
  );
}, 30_000);

afterAll(() => db.close());

const signUp = (help = "{teaching,driving}", extra = "", values = "") =>
  db.asServer(async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.volunteers (facility_id, name, phone, email, help_with, availability, consent_at, consent_text${extra})
       values ('kagal', 'Asha Kulkarni', '+91 98765 11111', 'asha@example.org', $1, 'Saturday mornings', now(),
               'I agree that Snehabandh may contact me about volunteering.'${values})
       returning id`,
      [help],
    );
    return rows[0].id;
  });

describe("volunteer sign-ups", () => {
  it("lets the website add a sign-up, and staff read it, change its stage and add a note", async () => {
    const id = await signUp();
    const seen = await db.asUser(STAFF, (tx) =>
      tx.query<{ name: string; help_with: string[] }>("select name, help_with from public.volunteers where id = $1", [id]),
    );
    expect(seen.rows).toEqual([{ name: "Asha Kulkarni", help_with: ["teaching", "driving"] }]);
    await db.asUser(STAFF, (tx) => tx.query("update public.volunteers set status = 'contacted' where id = $1", [id]));
    await db.asUser(STAFF, (tx) =>
      tx.query("insert into public.inbox_notes (volunteer_id, body) values ($1, 'Called, will come on Saturday.')", [id]),
    );
    const notes = await db.asUser(STAFF, (tx) =>
      tx.query<{ written_by: string }>("select written_by from public.inbox_notes where volunteer_id = $1", [id]),
    );
    expect(notes.rows).toEqual([{ written_by: STAFF }]);
    const log = await db.asServer((tx) =>
      tx.query<{ details: Record<string, unknown> }>(
        "select details from public.change_log where table_name = 'volunteers' and record_id = $1",
        [id],
      ),
    );
    expect(log.rows).toHaveLength(1);
    expect(log.rows[0].details.status).toEqual({ from: "new", to: "contacted" });
    for (const personal of ["name", "phone", "email", "availability", "message"]) {
      expect(log.rows[0].details[personal]).toBeUndefined();
    }
  });

  it("keeps sign-ups from visitors and people not on the staff list, and what the person wrote from staff", async () => {
    const id = await signUp();
    await expect(db.asAnon((tx) => tx.query("select id from public.volunteers"))).rejects.toThrow(/permission denied/);
    const stranger = await db.asUser(STRANGER, (tx) => tx.query("select id from public.volunteers"));
    expect(stranger.rows).toEqual([]);
    await expect(
      db.asUser(STAFF, (tx) => tx.query("update public.volunteers set phone = '+91 90000 00000' where id = $1", [id])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          "insert into public.volunteers (facility_id, name, phone, help_with, availability, consent_at, consent_text) values ('kagal', 'Fake', '+91 98765 22222', '{events}', 'Any time', now(), 'I agree to be contacted about volunteering.')",
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(db.asUser(STAFF, (tx) => tx.query("delete from public.volunteers where id = $1", [id]))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("refuses an unknown way to help, or none", async () => {
    await expect(signUp("{gardening}")).rejects.toThrow(/check/);
    await expect(signUp("{}")).rejects.toThrow(/check/);
  });

  it("removes sign-ups untouched for a year, except active volunteers, with their notes", async () => {
    const old = await signUp("{events}", ", status_changed_at", ", now() - interval '13 months'");
    const active = await signUp("{events}", ", status, status_changed_at", ", 'active', now() - interval '3 years'");
    const recent = await signUp("{events}", ", status_changed_at", ", now() - interval '11 months'");
    await db.asUser(STAFF, (tx) => tx.query("insert into public.inbox_notes (volunteer_id, body) values ($1, 'Old note')", [old]));

    await expect(db.asUser(STAFF, (tx) => tx.query("select public.remove_old_volunteers()"))).rejects.toThrow(/permission denied/);
    const removed = await db.asServer((tx) => tx.query<{ n: number }>("select public.remove_old_volunteers() as n"));
    expect(removed.rows[0].n).toBeGreaterThanOrEqual(1);

    const left = await db.asServer((tx) =>
      tx.query<{ id: string }>("select id from public.volunteers where id = any($1::uuid[])", [[old, active, recent]]),
    );
    expect(left.rows.map((r) => r.id).sort()).toEqual([active, recent].sort());
    const notes = await db.asServer((tx) => tx.query("select id from public.inbox_notes where volunteer_id = $1", [old]));
    expect(notes.rows).toEqual([]);
    const log = await db.asServer((tx) =>
      tx.query<{ details: Record<string, unknown> }>(
        "select details from public.change_log where table_name = 'volunteers' and record_id = $1 and action = 'removed'",
        [old],
      ),
    );
    expect(log.rows).toEqual([{ details: { reason: "keeping_period" } }]);
  });

  it("starts the year again when staff change the stage", async () => {
    const id = await signUp("{events}", ", status_changed_at", ", now() - interval '13 months'");
    await db.asUser(STAFF, (tx) => tx.query("update public.volunteers set status = 'not_going_ahead' where id = $1", [id]));
    await db.asServer((tx) => tx.query("select public.remove_old_volunteers()"));
    const left = await db.asServer((tx) => tx.query("select id from public.volunteers where id = $1", [id]));
    expect(left.rows).toHaveLength(1);
  });
});
