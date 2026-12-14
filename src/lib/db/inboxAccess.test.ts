import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Who may read and handle enquiries, visit requests and their notes
// (supabase/migrations/*_inbox.sql).

let db: TestDatabase;
let enquiryId = "";
let visitId = "";

const SUPER = "super@example.org";
const STAFF = "staff@example.org";
const STRANGER = "stranger@example.org";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer(async (tx) => {
    await tx.query(
      `insert into public.staff (email, name, role) values ($1, 'Super Admin', 'super_admin'), ($2, 'Staff Member', 'staff')`,
      [SUPER, STAFF],
    );
    const enquiry = await tx.query<{ id: string }>(
      `insert into public.enquiries (facility_id, name, phone, stay_for, stay_length, room_type, message, consent_at, consent_text)
       values ('kagal', 'Asha Kulkarni', '98765 43210', 'relative', 'long', 'notSure', 'For my mother', now(), 'I agree to be contacted.')
       returning id`,
    );
    enquiryId = enquiry.rows[0].id;
    const visit = await tx.query<{ id: string }>(
      `insert into public.visit_requests (facility_id, name, phone, visit_date, time_of_day, visitors, consent_at, consent_text)
       values ('kagal', 'Ravi Patil', '91234 56789', '2026-12-20', 'morning', 2, now(), 'I agree to be contacted.')
       returning id`,
    );
    visitId = visit.rows[0].id;
  });
}, 30_000);

afterAll(() => db.close());

const count = (email: string, table: string) =>
  db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ n: number }>(`select count(*)::int as n from public.${table}`);
    return rows[0].n;
  });

describe("reading the inbox", () => {
  it("staff see enquiries and visit requests, new ones first in line", async () => {
    const status = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ name: string; status: string }>("select name, status from public.enquiries");
      return rows;
    });
    expect(status).toEqual([{ name: "Asha Kulkarni", status: "new" }]);
    expect(await count(STAFF, "visit_requests")).toBe(1);
  });

  it("signed-in strangers see nothing, and the public is refused", async () => {
    expect(await count(STRANGER, "enquiries")).toBe(0);
    expect(await count(STRANGER, "visit_requests")).toBe(0);
    for (const table of ["enquiries", "visit_requests", "inbox_notes"]) {
      await expect(db.asAnon((tx) => tx.query(`select * from public.${table}`))).rejects.toThrow(/permission denied/);
    }
  });
});

describe("changing status", () => {
  it("staff can decline an enquiry with a reason, and it goes in the change log without personal details", async () => {
    await db.asUser(STAFF, (tx) =>
      tx.query("update public.enquiries set status = 'declined', decline_reason = 'Needs nursing care' where id = $1", [enquiryId]),
    );
    const log = await db.asUser(SUPER, async (tx) => {
      const { rows } = await tx.query<{ changed_by: string; details: Record<string, unknown> }>(
        "select changed_by, details from public.change_log where table_name = 'enquiries' and record_id = $1",
        [enquiryId],
      );
      return rows;
    });
    expect(log).toEqual([
      {
        changed_by: STAFF,
        details: { status: { from: "new", to: "declined" }, decline_reason: { hidden: true } },
      },
    ]);
  });

  it("drops the decline reason when the enquiry is no longer declined", async () => {
    const reason = await db.asUser(STAFF, async (tx) => {
      await tx.query("update public.enquiries set status = 'approved' where id = $1", [enquiryId]);
      const { rows } = await tx.query<{ decline_reason: string | null }>(
        "select decline_reason from public.enquiries where id = $1",
        [enquiryId],
      );
      return rows[0].decline_reason;
    });
    expect(reason).toBeNull();
  });

  it("staff cannot change what the visitor wrote, set an unknown status, or delete anything", async () => {
    await expect(
      db.asUser(STAFF, (tx) => tx.query("update public.enquiries set name = 'Someone else' where id = $1", [enquiryId])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(STAFF, (tx) => tx.query("update public.visit_requests set visit_date = '2027-01-01' where id = $1", [visitId])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(STAFF, (tx) => tx.query("update public.visit_requests set status = 'lost' where id = $1", [visitId])),
    ).rejects.toThrow(/check constraint/);
    for (const table of ["enquiries", "visit_requests", "inbox_notes"]) {
      await expect(db.asUser(SUPER, (tx) => tx.query(`delete from public.${table}`))).rejects.toThrow(/permission denied/);
    }
  });

  it("signed-in strangers change nothing", async () => {
    const changed = await db.asUser(STRANGER, async (tx) => {
      const { rowCount } = await tx.query("update public.visit_requests set status = 'cancelled' where id = $1", [visitId]);
      return rowCount;
    });
    expect(changed).toBe(0);
  });
});

describe("notes", () => {
  it("staff add notes in their own name; nobody can edit, delete or forge the author", async () => {
    await db.asUser(STAFF, (tx) =>
      tx.query("insert into public.inbox_notes (visit_request_id, body) values ($1, 'Called, will come at 10')", [visitId]),
    );
    const notes = await db.asUser(SUPER, async (tx) => {
      const { rows } = await tx.query<{ body: string; written_by: string }>(
        "select body, written_by from public.inbox_notes where visit_request_id = $1",
        [visitId],
      );
      return rows;
    });
    expect(notes).toEqual([{ body: "Called, will come at 10", written_by: STAFF }]);

    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query("insert into public.inbox_notes (visit_request_id, body, written_by) values ($1, 'x', $2)", [visitId, SUPER]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(db.asUser(SUPER, (tx) => tx.query("update public.inbox_notes set body = 'changed'"))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("a note belongs to exactly one enquiry or visit, and is not blank", async () => {
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query("insert into public.inbox_notes (enquiry_id, visit_request_id, body) values ($1, $2, 'x')", [enquiryId, visitId]),
      ),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.asUser(STAFF, (tx) => tx.query("insert into public.inbox_notes (enquiry_id, body) values ($1, '   ')", [enquiryId])),
    ).rejects.toThrow(/check constraint/);
  });

  it("strangers cannot add notes", async () => {
    await expect(
      db.asUser(STRANGER, (tx) => tx.query("insert into public.inbox_notes (enquiry_id, body) values ($1, 'x')", [enquiryId])),
    ).rejects.toThrow(/row-level security/);
  });
});
