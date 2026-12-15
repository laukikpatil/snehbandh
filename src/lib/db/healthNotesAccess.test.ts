import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Health note rules enforced by the database
// (supabase/migrations/*_health_notes.sql): only care staff and super admins
// can read or change them, who changed them is always the signed-in person,
// and the change log never copies them.

let db: TestDatabase;
let resident = "";

const SUPER = "super@example.org";
const STAFF = "staff@example.org";
const CARE = "care@example.org";
const FORMER = "former@example.org";
const STRANGER = "stranger@example.org";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer((tx) =>
    tx.query(
      `insert into public.staff (email, name, role, care, active) values
         ($1, 'Super Admin', 'super_admin', false, true),
         ($2, 'Staff Member', 'staff', false, true),
         ($3, 'Care Staff', 'staff', true, true),
         ($4, 'Former Carer', 'staff', true, false)`,
      [SUPER, STAFF, CARE, FORMER],
    ),
  );
  resident = await db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>(
      "insert into public.room_types (facility_id, name) values ('kagal', 'Single room') returning id",
    );
    const room = await tx.query<{ id: string }>("select public.save_room(null, $1, '101', 1) as id", [type.rows[0].id]);
    const bed = await tx.query<{ id: string }>("select id from public.beds where room_id = $1", [room.rows[0].id]);
    const booking = await tx.query<{ id: string }>(
      `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
       values ('kagal', $1, 'Kamala Deshpande', '98765 43210', 'long', '2026-12-10', null) returning id`,
      [bed.rows[0].id],
    );
    const { rows } = await tx.query<{ id: string }>(
      `select public.add_resident($1, 'Kamala Deshpande', null, null, null,
         'I agree that Snehabandh keeps these details to look after me.', '2026-12-10') as id`,
      [booking.rows[0].id],
    );
    return rows[0].id;
  });
}, 30_000);

afterAll(() => db.close());

const save = (email: string, medicines: string) =>
  db.asUser(email, (tx) =>
    tx.query("select public.save_health_notes($1, 'Dr Patil', '98220 12345', $2, 'Penicillin', 'Needs help with stairs')", [
      resident,
      medicines,
    ]),
  );

const read = (email: string) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ medicines: string; updated_by: string; facility_id: string }>(
      "select medicines, updated_by, facility_id from public.health_notes where id = $1",
      [resident],
    );
    return rows;
  });

describe("health notes", () => {
  it("care staff add and change them, and the database records who did it", async () => {
    await save(CARE, "Metformin 500 mg morning");
    expect(await read(CARE)).toEqual([{ medicines: "Metformin 500 mg morning", updated_by: CARE, facility_id: "kagal" }]);
    await save(SUPER, "Metformin 500 mg morning and night");
    expect(await read(SUPER)).toEqual([
      { medicines: "Metformin 500 mg morning and night", updated_by: SUPER, facility_id: "kagal" },
    ]);
  });

  it("other staff, former care staff and strangers can neither see nor change them", async () => {
    for (const email of [STAFF, FORMER, STRANGER]) {
      expect(await read(email)).toEqual([]);
      await expect(save(email, "changed")).rejects.toThrow(/Only care staff/);
    }
    await expect(
      db.asUser(STAFF, (tx) => tx.query("update public.health_notes set medicines = 'x' where id = $1", [resident])),
    ).resolves.toMatchObject({ affectedRows: 0 });
    await expect(db.asAnon((tx) => tx.query("select * from public.health_notes"))).rejects.toThrow(/permission denied/);
  });

  it("who changed them cannot be faked", async () => {
    await expect(
      db.asUser(CARE, (tx) => tx.query("update public.health_notes set updated_by = 'someone@else.org' where id = $1", [resident])),
    ).rejects.toThrow(/permission denied/);
  });

  it("the change log says the notes changed but never copies them", async () => {
    const log = await db.asServer(async (tx) => {
      const { rows } = await tx.query<{ action: string; record_id: string; details: unknown }>(
        "select action, record_id, details from public.change_log where table_name = 'health_notes' order by changed_at",
      );
      return rows;
    });
    expect(log.map((r) => r.action)).toEqual(["added", "changed"]);
    expect(log.every((r) => r.record_id === resident)).toBe(true);
    const text = JSON.stringify(log);
    for (const secret of ["Metformin", "Dr Patil", "12345", "Penicillin", "stairs"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("refuses notes that are far too long", async () => {
    await expect(save(CARE, "x".repeat(2001))).rejects.toThrow(/check constraint/);
  });
});
