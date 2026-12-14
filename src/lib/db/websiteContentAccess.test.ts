import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Website content rules enforced by the database
// (supabase/migrations/*_website_content.sql): visitors read what is shown,
// only active staff change it, nothing is deleted, and changes are logged.

let db: TestDatabase;

const STAFF = "staff@example.org";
const STRANGER = "stranger@example.org";
const PHOTO = "0b7a3c2e-4f1d-4c8a-9e2b-1a2b3c4d5e6f.jpg";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer((tx) =>
    tx.query(`insert into public.staff (email, name, role) values ($1, 'Staff Member', 'staff')`, [STAFF]),
  );
}, 30_000);

afterAll(() => db.close());

const setText = (email: string, key: string, value: string) =>
  db.asUser(email, (tx) =>
    tx.query("insert into public.site_text (facility_id, key, value) values ('kagal', $1, $2)", [key, value]),
  );

describe("website text", () => {
  it("lets staff set text that visitors can read, and records who changed it", async () => {
    await setText(STAFF, "phone_main", "+91 98765 43210");
    await db.asUser(STAFF, (tx) =>
      tx.query("update public.site_text set value = '+91 91234 56789' where key = 'phone_main'"),
    );
    const seen = await db.asAnon((tx) => tx.query<{ value: string }>("select value from public.site_text where key = 'phone_main'"));
    expect(seen.rows).toEqual([{ value: "+91 91234 56789" }]);
    const who = await db.asServer((tx) => tx.query<{ updated_by: string }>("select updated_by from public.site_text"));
    expect(who.rows[0].updated_by).toBe(STAFF);
    const log = await db.asServer((tx) =>
      tx.query<{ action: string }>("select action from public.change_log where table_name = 'site_text' order by changed_at"),
    );
    expect(log.rows.map((r) => r.action)).toEqual(["added", "changed"]);
  });

  it("refuses visitors, people not on the staff list, and unknown pieces of text", async () => {
    await expect(
      db.asAnon((tx) => tx.query("insert into public.site_text (facility_id, key, value) values ('kagal', 'email', 'x@y.org')")),
    ).rejects.toThrow(/permission denied/);
    await expect(setText(STRANGER, "email", "x@y.org")).rejects.toThrow(/row-level security/);
    await expect(setText(STAFF, "bank_account", "123")).rejects.toThrow(/check/);
    await expect(db.asAnon((tx) => tx.query("select updated_by from public.site_text"))).rejects.toThrow(/permission denied/);
  });
});

describe("questions, team and photos", () => {
  it("shows visitors only what is not hidden, and never deletes", async () => {
    const id = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.faq_items (facility_id, question, answer) values ('kagal', 'Are meals included?', 'Yes, three a day.') returning id",
      );
      await tx.query(
        "insert into public.faq_items (facility_id, question, answer, active) values ('kagal', 'Old question?', 'Old answer.', false)",
      );
      return rows[0].id;
    });
    const seen = await db.asAnon((tx) => tx.query<{ question: string }>("select question from public.faq_items"));
    expect(seen.rows.map((r) => r.question)).toEqual(["Are meals included?"]);
    await expect(db.asUser(STAFF, (tx) => tx.query("delete from public.faq_items where id = $1", [id]))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("lets staff add team members and photos, but not people off the staff list", async () => {
    await db.asUser(STAFF, async (tx) => {
      const member = await tx.query<{ id: string }>(
        "insert into public.team_members (facility_id, name, role) values ('kagal', 'Nilima Patil', 'Founder') returning id",
      );
      await tx.query(
        "insert into public.photos (facility_id, path, place, team_member_id, alt_text) values ('kagal', $1, 'team', $2, 'Nilima Patil smiling')",
        [PHOTO, member.rows[0].id],
      );
    });
    const seen = await db.asAnon((tx) => tx.query<{ path: string }>("select path from public.photos"));
    expect(seen.rows).toEqual([{ path: PHOTO }]);
    await expect(
      db.asUser(STRANGER, (tx) =>
        tx.query("insert into public.team_members (facility_id, name, role) values ('kagal', 'Someone', 'Helper')"),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("refuses a photo without a description, at an odd address, or in the wrong place", async () => {
    const photo = (path: string, place: string, alt: string) =>
      db.asUser(STAFF, (tx) =>
        tx.query("insert into public.photos (facility_id, path, place, alt_text) values ('kagal', $1, $2, $3)", [path, place, alt]),
      );
    await expect(photo("1b7a3c2e-4f1d-4c8a-9e2b-1a2b3c4d5e6f.jpg", "gallery", "")).rejects.toThrow(/check/);
    await expect(photo("../secret.png", "gallery", "A garden")).rejects.toThrow(/check/);
    await expect(photo("2b7a3c2e-4f1d-4c8a-9e2b-1a2b3c4d5e6f.jpg", "team", "A person")).rejects.toThrow(/check/);
    await photo("3b7a3c2e-4f1d-4c8a-9e2b-1a2b3c4d5e6f.jpg", "gallery", "The garden in the evening");
  });
});

describe("photo uploads", () => {
  const upload = (email: string, bucket: string) =>
    db.asUser(email, (tx) => tx.query("insert into storage.objects (bucket_id, name) values ($1, 'x.jpg')", [bucket]));

  it("lets only active staff upload, and only to the photos bucket", async () => {
    await upload(STAFF, "photos");
    await expect(upload(STRANGER, "photos")).rejects.toThrow(/row-level security/);
    await db.asServer((tx) => tx.query("insert into storage.buckets (id, name) values ('other', 'other')"));
    await expect(upload(STAFF, "other")).rejects.toThrow(/row-level security/);
  });

  it("lets staff remove a file only while no photo record uses it", async () => {
    const remove = (email: string, name: string) =>
      db.asUser(email, async (tx) => {
        const { rowCount } = await tx.query("delete from storage.objects where bucket_id = 'photos' and name = $1", [name]);
        return rowCount;
      });
    const used = "3b7a3c2e-4f1d-4c8a-9e2b-1a2b3c4d5e6f.jpg";
    await db.asServer((tx) =>
      tx.query("insert into storage.objects (bucket_id, name) values ('photos', $1), ('photos', 'orphan.jpg')", [used]),
    );
    expect(await remove(STAFF, used)).toBe(0);
    expect(await remove(STRANGER, "orphan.jpg")).toBe(0);
    expect(await remove(STAFF, "orphan.jpg")).toBe(1);
  });
});
