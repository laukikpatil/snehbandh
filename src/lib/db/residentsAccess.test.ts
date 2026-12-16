import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Resident rules enforced by the database (supabase/migrations/*_residents.sql):
// staff only, consent always recorded in the recorder's own name, ID kept
// as type and last 4 only, the stay linked in one step, and no personal
// details in the change log.

let db: TestDatabase;
let bed = "";
let stays = 0;

const SUPER = "super@example.org";
const STAFF = "staff@example.org";
const CARE = "care@example.org";
const FORMER = "former@example.org";
const STRANGER = "stranger@example.org";
const CONSENT =
  "I agree that Snehabandh keeps these details to look after me during my stay.";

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
  bed = await db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>(
      "insert into public.room_types (facility_id, name) values ('kagal', 'Single room') returning id",
    );
    const room = await tx.query<{ id: string }>(
      "select public.save_room(null, $1, '101', 1) as id",
      [type.rows[0].id],
    );
    const beds = await tx.query<{ id: string }>(
      "select id from public.beds where room_id = $1",
      [room.rows[0].id],
    );
    return beds.rows[0].id;
  });
}, 30_000);

/** A new stay of its own: a stay has at most one resident. */
const newStay = () =>
  db.asUser(SUPER, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
       values ('kagal', $1, 'Kamala Deshpande', '98765 43210', 'short', date '2026-01-01' + $2::int, date '2026-01-01' + $2::int + 2)
       returning id`,
      [bed, 3 * stays++],
    );
    return rows[0].id;
  });

afterAll(() => db.close());

const addResident = (
  email: string,
  {
    idType = "aadhaar",
    last4 = "1234",
    consent = CONSENT,
    on = "2026-12-10",
  } = {},
) =>
  newStay().then((booking) =>
    db.asUser(email, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "select public.add_resident($1, 'Kamala Deshpande', '98765 43210', $2, $3, $4, $5) as id",
        [booking, idType, last4, consent, on],
      );
      return rows[0].id;
    }),
  );

describe("adding a resident", () => {
  it("records the resident with their consent and links the stay in one step", async () => {
    const id = await addResident(STAFF);
    const row = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query(
        `select r.consent_recorded_by, r.consent_given_on::text, b.resident_id
         from public.residents r join public.bookings b on b.resident_id = r.id where r.id = $1`,
        [id],
      );
      return rows[0];
    });
    expect(row).toEqual({
      consent_recorded_by: STAFF,
      consent_given_on: "2026-12-10",
      resident_id: id,
    });
  });

  it("needs consent wording, and no consent date in the future", async () => {
    await expect(addResident(STAFF, { consent: "ok" })).rejects.toThrow(
      /check/,
    );
    await expect(addResident(STAFF, { on: "2099-01-01" })).rejects.toThrow(
      /check/,
    );
  });

  it("keeps only the type and last 4 characters of an ID, always together", async () => {
    await expect(addResident(STAFF, { last4: "123456789012" })).rejects.toThrow(
      /check/,
    );
    await expect(addResident(STAFF, { idType: "ration_card" })).rejects.toThrow(
      /check/,
    );
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          `insert into public.residents (facility_id, full_name, id_type, consent_text, consent_given_on)
           values ('kagal', 'Asha Kulkarni', 'pan', $1, '2026-12-10')`,
          [CONSENT],
        ),
      ),
    ).rejects.toThrow(/check/);
  });

  it("cannot be recorded in someone else's name, or have its consent rewritten", async () => {
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          `insert into public.residents (facility_id, full_name, consent_text, consent_given_on, consent_recorded_by)
           values ('kagal', 'Asha Kulkarni', $1, '2026-12-10', 'someone@example.org')`,
          [CONSENT],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    const id = await addResident(STAFF);
    await expect(
      db.asUser(SUPER, (tx) =>
        tx.query(
          "update public.residents set consent_text = 'changed later on' where id = $1",
          [id],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("who may see and change residents", () => {
  it("strangers, former staff and the public see nothing and add nothing", async () => {
    await addResident(STAFF);
    for (const email of [STRANGER, FORMER]) {
      const seen = await db.asUser(
        email,
        async (tx) => (await tx.query("select id from public.residents")).rows,
      );
      expect(seen).toEqual([]);
      await expect(addResident(email)).rejects.toThrow();
    }
    await expect(
      db.asAnon((tx) => tx.query("select id from public.residents")),
    ).rejects.toThrow(/permission denied/);
  });

  it("nobody can delete a resident or a contact", async () => {
    const id = await addResident(STAFF);
    await expect(
      db.asUser(SUPER, (tx) =>
        tx.query("delete from public.residents where id = $1", [id]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(SUPER, (tx) =>
        tx.query("delete from public.emergency_contacts"),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("knows who is care staff: super admins and active staff marked as care", async () => {
    const care = async (email: string) =>
      db.asUser(
        email,
        async (tx) =>
          (await tx.query<{ c: boolean }>("select public.is_care_staff() as c"))
            .rows[0].c,
      );
    expect(await care(SUPER)).toBe(true);
    expect(await care(CARE)).toBe(true);
    expect(await care(STAFF)).toBe(false);
    expect(await care(FORMER)).toBe(false);
    expect(await care(STRANGER)).toBe(false);
  });

  it("only super admins can mark someone as care staff", async () => {
    await expect(
      db.asUser(STAFF, async (tx) => {
        const { rowCount } = await tx.query(
          "update public.staff set care = true where email = $1",
          [STAFF],
        );
        if (!rowCount) throw new Error("permission denied: no rows changed");
      }),
    ).rejects.toThrow(/permission denied/);
    await db.asUser(SUPER, (tx) =>
      tx.query("update public.staff set care = true where email = $1", [STAFF]),
    );
    await db.asUser(SUPER, (tx) =>
      tx.query("update public.staff set care = false where email = $1", [
        STAFF,
      ]),
    );
  });
});

describe("emergency contacts and the change log", () => {
  it("staff add a contact; the log says what changed but never copies names, phones or ID digits", async () => {
    const id = await addResident(CARE);
    await db.asUser(STAFF, async (tx) => {
      await tx.query(
        "insert into public.emergency_contacts (resident_id, name, relationship, phone) values ($1, 'Anil Deshpande', 'Son', '91234 56789')",
        [id],
      );
      await tx.query(
        "update public.residents set phone = '90000 11111', id_last4 = '9876' where id = $1",
        [id],
      );
    });
    const log = await db.asUser(SUPER, async (tx) => {
      const { rows } = await tx.query<{ details: unknown }>(
        "select details from public.change_log where table_name in ('residents', 'emergency_contacts')",
      );
      return JSON.stringify(rows);
    });
    expect(log).not.toMatch(
      /Kamala|Anil|98765|91234|90000|1234|9876|Son|agree/,
    );
    expect(log).toMatch(/"hidden":\s*true/);
  });
});
