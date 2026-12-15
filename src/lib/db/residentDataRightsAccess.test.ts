import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Removing a resident's details (supabase/migrations/*_resident_data_rights.sql):
// super admins only, never during a stay, the keeping period of one year,
// what is cleared and what is kept, and the change log.

let db: TestDatabase;
let bed = "";

const SUPER = "super@example.org";
const STAFF = "staff@example.org";
const CONSENT = "I agree that Snehabandh keeps these details to look after me.";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer((tx) =>
    tx.query(
      `insert into public.staff (email, name, role, care, active) values
         ($1, 'Super Admin', 'super_admin', false, true), ($2, 'Staff Member', 'staff', true, true)`,
      [SUPER, STAFF],
    ),
  );
  bed = await db.asUser(SUPER, async (tx) => {
    const type = await tx.query<{ id: string }>(
      "insert into public.room_types (facility_id, name) values ('kagal', 'Single room') returning id",
    );
    const room = await tx.query<{ id: string }>("select public.save_room(null, $1, '101', 1) as id", [type.rows[0].id]);
    const { rows } = await tx.query<{ id: string }>("select id from public.beds where room_id = $1", [room.rows[0].id]);
    return rows[0].id;
  });
}, 30_000);

afterAll(() => db.close());

/** A resident with one stay from `arrival` to `departure`, contacts and health notes. */
async function resident(arrival: string, departure: string) {
  return db.asUser(SUPER, async (tx) => {
    const booking = await tx.query<{ id: string }>(
      `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
       values ('kagal', $1, 'Kamala Deshpande', '98765 43210', 'short', $2, $3) returning id`,
      [bed, arrival, departure],
    );
    const id = booking.rows[0].id;
    const r = await tx.query<{ id: string }>(
      "select public.add_resident($1, 'Kamala Deshpande', '98765 43210', 'aadhaar', '1234', $2, $3) as id",
      [id, CONSENT, arrival],
    );
    const residentId = r.rows[0].id;
    await tx.query(
      "insert into public.emergency_contacts (resident_id, name, relationship, phone) values ($1, 'Ravi Deshpande', 'Son', '91234 56789')",
      [residentId],
    );
    await tx.query("select public.save_health_notes($1, 'Dr Patil', null, 'Metformin', null, null)", [residentId]);
    return { residentId, bookingId: id };
  });
}

const remove = (email: string, id: string, reason = "request") =>
  db.asUser(email, (tx) => tx.query("select public.remove_resident_details($1, $2)", [id, reason]));

const checkIn = (bookingId: string) =>
  db.asUser(SUPER, (tx) => tx.query("update public.bookings set status = 'checked_in' where id = $1", [bookingId]));

/** Checks the guest in and out, so the stay is over. */
const finish = async (bookingId: string) => {
  await checkIn(bookingId);
  await db.asUser(SUPER, (tx) => tx.query("update public.bookings set status = 'checked_out' where id = $1", [bookingId]));
};

describe("removing a resident's details", () => {
  it("is refused while the resident is staying, and to staff who are not super admins", async () => {
    const { residentId, bookingId } = await resident("2026-12-01", "2027-02-01");
    await expect(remove(SUPER, residentId)).rejects.toThrow(/stay booked or under way/);
    await checkIn(bookingId);
    await expect(remove(SUPER, residentId)).rejects.toThrow(/stay booked or under way/);
    await db.asUser(SUPER, (tx) => tx.query("update public.bookings set status = 'checked_out' where id = $1", [bookingId]));
    await expect(remove(STAFF, residentId)).rejects.toThrow(/Only super admins/);
  });

  it("on request, clears phone, ID, contacts, health notes and the stay's phone, keeping the name, consent and stays", async () => {
    const { residentId, bookingId } = await resident("2026-11-01", "2026-11-20");
    await checkIn(bookingId);
    await db.asUser(SUPER, (tx) => tx.query("update public.bookings set status = 'checked_out' where id = $1", [bookingId]));
    await remove(SUPER, residentId);
    const state = await db.asServer(async (tx) => {
      const r = await tx.query(
        "select full_name, phone, id_type, id_last4, consent_text, details_removed_on is not null as removed, removal_reason from public.residents where id = $1",
        [residentId],
      );
      const b = await tx.query("select guest_name, guest_phone, status from public.bookings where id = $1", [bookingId]);
      const c = await tx.query("select count(*)::int as n from public.emergency_contacts where resident_id = $1", [residentId]);
      const h = await tx.query("select count(*)::int as n from public.health_notes where id = $1", [residentId]);
      return { resident: r.rows[0], booking: b.rows[0], contacts: c.rows[0], notes: h.rows[0] };
    });
    expect(state).toEqual({
      resident: {
        full_name: "Kamala Deshpande",
        phone: null,
        id_type: null,
        id_last4: null,
        consent_text: CONSENT,
        removed: true,
        removal_reason: "request",
      },
      booking: { guest_name: "Kamala Deshpande", guest_phone: null, status: "checked_out" },
      contacts: { n: 0 },
      notes: { n: 0 },
    });
    await expect(remove(SUPER, residentId)).rejects.toThrow(/already removed/);
  });

  it("logs what was removed without copying any of it", async () => {
    const log = await db.asServer(async (tx) => {
      const { rows } = await tx.query<{ table_name: string; action: string; details: unknown }>(
        `select table_name, action, details from public.change_log
         where action = 'removed' or (action = 'changed' and (details ? 'details_removed_on' or details ? 'guest_phone'))`,
      );
      return rows;
    });
    expect(log.map((r) => `${r.table_name} ${r.action}`).sort()).toEqual([
      "bookings changed",
      "emergency_contacts removed",
      "health_notes removed",
      "residents changed",
    ]);
    const text = JSON.stringify(log);
    for (const secret of ["98765", "1234", "Ravi", "Metformin", "Dr Patil"]) expect(text).not.toContain(secret);
  });

  it("after the keeping period only once a year has passed since the last stay", async () => {
    const recent = await resident("2026-06-01", "2026-06-10");
    const old = await resident("2025-11-01", "2025-11-20");
    await finish(recent.bookingId);
    await finish(old.bookingId);
    await expect(remove(SUPER, recent.residentId, "keeping_period")).rejects.toThrow(/keeping period has not ended/);
    const due = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ id: string }>("select id from public.residents_past_keeping()");
      return rows.map((r) => r.id);
    });
    expect(due).toContain(old.residentId);
    expect(due).not.toContain(recent.residentId);
    await remove(SUPER, old.residentId, "keeping_period");
    const after = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ id: string }>("select id from public.residents_past_keeping()");
      return rows.map((r) => r.id);
    });
    expect(after).not.toContain(old.residentId);
  });

  it("outsiders cannot see who is past the keeping period", async () => {
    await expect(db.asAnon((tx) => tx.query("select * from public.residents_past_keeping()"))).rejects.toThrow(
      /permission denied/,
    );
    const rows = await db.asUser("stranger@example.org", async (tx) => {
      const { rows } = await tx.query("select * from public.residents_past_keeping()");
      return rows;
    });
    expect(rows).toEqual([]);
  });

  it("a stay's phone number still cannot be removed by anyone else", async () => {
    const { bookingId } = await resident("2026-10-01", "2026-10-05");
    await expect(
      db.asUser(SUPER, (tx) => tx.query("update public.bookings set guest_phone = null where id = $1", [bookingId])),
    ).rejects.toThrow(/permission denied|needs a phone number/);
  });
});
