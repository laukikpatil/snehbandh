import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Fixes from the phase 3 review (supabase/migrations/*_phase3_review_fixes.sql).

let db: TestDatabase;
let bed = "";
let stays = 0;

const SUPER = "super@example.org";
const STAFF = "staff@example.org";
const CONSENT = "I agree that Snehabandh keeps these details to look after me during my stay.";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer((tx) =>
    tx.query(
      `insert into public.staff (email, name, role, care) values ($1, 'Super Admin', 'super_admin', false), ($2, 'Staff Member', 'staff', true)`,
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

/** A finished three-night stay, each in its own week, optionally from an enquiry. */
const finishedStay = (enquiryId: string | null = null) =>
  db.asUser(STAFF, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.bookings (facility_id, bed_id, enquiry_id, guest_name, guest_phone, stay_length, arrival, departure)
       values ('kagal', $1, $2, 'Kamala Deshpande', '98765 43210', 'short', date '2025-01-01' + $3::int, date '2025-01-01' + $3::int + 3)
       returning id`,
      [bed, enquiryId, 7 * stays++],
    );
    await tx.query("update public.bookings set status = 'checked_in' where id = $1", [rows[0].id]);
    await tx.query("update public.bookings set status = 'checked_out' where id = $1", [rows[0].id]);
    return rows[0].id;
  });

const addResident = (booking: string, email = STAFF) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      "select public.add_resident($1, 'Kamala Deshpande', '98765 43210', 'aadhaar', '1234', $2, '2025-01-01') as id",
      [booking, CONSENT],
    );
    return rows[0].id;
  });

const remove = (resident: string) =>
  db.asUser(SUPER, (tx) => tx.query("select public.remove_resident_details($1, 'request')", [resident]));

describe("a resident whose details were removed", () => {
  it("cannot have details, contacts or health notes added back, or a stay linked", async () => {
    const resident = await addResident(await finishedStay());
    await remove(resident);
    await expect(
      db.asUser(STAFF, (tx) => tx.query("update public.residents set phone = '91234 56789' where id = $1", [resident])),
    ).rejects.toMatchObject({ hint: "details_removed" });
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          "insert into public.emergency_contacts (resident_id, name, relationship, phone) values ($1, 'Ravi Joshi', 'Son', '91234 56789')",
          [resident],
        ),
      ),
    ).rejects.toMatchObject({ hint: "details_removed" });
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query("select public.save_health_notes($1, null, null, 'Metformin 500 mg', null, null)", [resident]),
      ),
    ).rejects.toMatchObject({ hint: "details_removed" });
  });

  it("comes back as a new record with new consent on a new stay", async () => {
    const first = await addResident(await finishedStay());
    await remove(first);
    const again = await addResident(await finishedStay());
    expect(again).not.toBe(first);
  });
});

describe("removing a resident's details", () => {
  it("also removes the enquiry their stay came from, with its notes, and logs it without details", async () => {
    const enquiry = await db.asServer(async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.enquiries (facility_id, name, phone, stay_for, stay_length, room_type, message, consent_at, consent_text)
         values ('kagal', 'Kamala Deshpande', '98765 43210', 'self', 'short', 'notSure', 'I take insulin every morning', now(), 'I agree to be contacted.')
         returning id`,
      );
      await tx.query("insert into public.inbox_notes (enquiry_id, body, written_by) values ($1, 'Diabetic, needs ground floor', $2)", [
        rows[0].id,
        STAFF,
      ]);
      return rows[0].id;
    });
    const stay = await finishedStay(enquiry);
    await remove(await addResident(stay));
    const left = await db.asServer(async (tx) => ({
      enquiries: (await tx.query("select 1 from public.enquiries where id = $1", [enquiry])).rows.length,
      notes: (await tx.query("select 1 from public.inbox_notes where enquiry_id = $1", [enquiry])).rows.length,
      stay: (await tx.query("select enquiry_id, guest_name, guest_phone from public.bookings where id = $1", [stay])).rows[0],
      log: (
        await tx.query("select changed_by, details from public.change_log where table_name = 'enquiries' and record_id = $1", [enquiry])
      ).rows,
      all: JSON.stringify((await tx.query("select * from public.change_log")).rows),
    }));
    expect(left.enquiries).toBe(0);
    expect(left.notes).toBe(0);
    expect(left.stay).toEqual({ enquiry_id: null, guest_name: "Kamala Deshpande", guest_phone: null });
    expect(left.log).toEqual([{ changed_by: SUPER, details: { reason: "request" } }]);
    expect(left.all).not.toMatch(/insulin|Diabetic|98765|1234|aadhaar/);
  });
});

describe("adding a resident to a stay", () => {
  it("is refused when the stay already has one, and staff cannot relink stays by hand", async () => {
    const stay = await finishedStay();
    await addResident(stay);
    await expect(addResident(stay)).rejects.toMatchObject({ hint: "already_linked" });
    await expect(
      db.asUser(STAFF, (tx) => tx.query("update public.bookings set resident_id = null where id = $1", [stay])),
    ).rejects.toThrow(/permission denied/);
    await expect(addResident(await finishedStay(), "stranger@example.org")).rejects.toThrow(/Only staff/);
  });

  it("never needs a phone number to be missing on a new booking", async () => {
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query(
          `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
           values ('kagal', $1, 'No Phone', null, 'short', '2030-01-01', '2030-01-02')`,
          [bed],
        ),
      ),
    ).rejects.toThrow(/needs a phone number/);
  });
});

describe("online payment links", () => {
  const link = async (status: "created" | "expired" | "cancelled", shortUrl = "https://rzp.io/i/abc123") => {
    const booking = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.bookings (facility_id, bed_id, guest_name, guest_phone, stay_length, arrival, departure)
         values ('kagal', $1, 'Kamala Deshpande', '98765 43210', 'short', date '2028-01-01' + $2::int, date '2028-01-01' + $2::int + 2)
         returning id`,
        [bed, 7 * stays++],
      );
      return rows[0].id;
    });
    const made = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.payment_links (booking_id, amount) values ($1, 500) returning id",
        [booking],
      );
      const id = rows[0].id;
      const plink = `plink_${id.replace(/-/g, "").slice(0, 14)}`;
      await tx.query("update public.payment_links set status = 'created', razorpay_id = $2, short_url = $3 where id = $1", [
        id,
        plink,
        shortUrl,
      ]);
      if (status === "cancelled") await tx.query("update public.payment_links set status = 'cancelled' where id = $1", [id]);
      return { id, plink };
    });
    if (status === "expired") {
      await db.asServer((tx) => tx.query("select public.record_payment_link_closed($1, $2, 'expired')", [made.id, made.plink]));
    }
    return made;
  };
  const pay = (id: string, plink: string, paidOn: string | null = null) =>
    db.asServer(async (tx) => {
      const { rows } = await tx.query<{ r: string }>(
        "select public.record_payment_link_paid($1, $2, 'pay_TEST1', 50000, $3) as r",
        [id, plink, paidOn],
      );
      return rows[0].r;
    });

  it("flags money paid on an expired link for staff instead of dropping it", async () => {
    const { id, plink } = await link("expired");
    expect(await pay(id, plink)).toBe("needs_attention");
    const row = await db.asServer(async (tx) =>
      (await tx.query("select status, paid_reference from public.payment_links where id = $1", [id])).rows[0],
    );
    expect(row).toEqual({ status: "needs_attention", paid_reference: "pay_TEST1" });
  });

  it("dates the receipt on the day the family paid", async () => {
    const { id, plink } = await link("created");
    expect(await pay(id, plink, "2026-12-01")).toBe("recorded");
    const paidOn = await db.asServer(async (tx) =>
      (
        await tx.query<{ paid_on: string }>(
          "select p.paid_on::text from public.payments p join public.payment_links l on l.payment_id = p.id where l.id = $1",
          [id],
        )
      ).rows[0].paid_on,
    );
    expect(paidOn).toBe("2026-12-01");
  });

  it("only accepts Razorpay's own short address as the link to send", async () => {
    await expect(link("created", "https://pay.example.com/snehabandh")).rejects.toThrow(/payment_links_razorpay_address/);
  });
});
