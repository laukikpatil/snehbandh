import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Who may see and change the staff list and the change log, enforced by the
// database itself (supabase/migrations/*_staff_and_change_log.sql).

let db: TestDatabase;

const SUPER = "super@example.org";
const STAFF = "staff@example.org";
const GONE = "gone@example.org";
const STRANGER = "stranger@example.org";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer((tx) =>
    tx.query(
      `insert into public.staff (email, name, role, active) values
         ($1, 'Super Admin', 'super_admin', true),
         ($2, 'Staff Member', 'staff', true),
         ($3, 'Former Staff', 'staff', false)`,
      [SUPER, STAFF, GONE],
    ),
  );
}, 30_000);

afterAll(() => db.close());

async function staffEmails(email: string): Promise<string[]> {
  return db.asUser(email, async (tx) => {
    const { rows } = await tx.query<{ email: string }>("select email from public.staff order by email");
    return rows.map((r) => r.email);
  });
}

describe("seeing the staff list", () => {
  it("active staff and super admins can see it", async () => {
    expect(await staffEmails(STAFF)).toContain(SUPER);
    expect(await staffEmails(SUPER)).toContain(STAFF);
  });

  it("signed-in strangers and former staff see nothing", async () => {
    expect(await staffEmails(STRANGER)).toEqual([]);
    expect(await staffEmails(GONE)).toEqual([]);
  });

  it("visitors who are not signed in are refused outright", async () => {
    await expect(db.asAnon((tx) => tx.query("select * from public.staff"))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("matches the sign-in email whatever its capital letters", async () => {
    expect(await staffEmails("Staff@Example.org")).toContain(SUPER);
  });
});

describe("changing the staff list", () => {
  it("a super admin can add staff, and the change is logged with who did it", async () => {
    await db.asUser(SUPER, (tx) =>
      tx.query("insert into public.staff (email, name) values ('new.person@example.org', 'New Person')"),
    );
    const log = await db.asUser(SUPER, async (tx) => {
      const { rows } = await tx.query<{ changed_by: string; action: string; details: Record<string, unknown> }>(
        "select changed_by, action, details from public.change_log where table_name = 'staff' and details ->> 'email' = 'new.person@example.org'",
      );
      return rows;
    });
    expect(log).toEqual([
      expect.objectContaining({
        changed_by: SUPER,
        action: "added",
        details: expect.objectContaining({ name: "New Person", role: "staff", active: true }),
      }),
    ]);
  });

  it("a super admin can change a role, and the log shows from and to", async () => {
    await db.asServer((tx) =>
      tx.query("insert into public.staff (email, name) values ('promote.me@example.org', 'Promote Me')"),
    );
    await db.asUser(SUPER, (tx) =>
      tx.query("update public.staff set role = 'super_admin' where email = 'promote.me@example.org'"),
    );
    const details = await db.asServer(async (tx) => {
      const { rows } = await tx.query<{ details: unknown }>(
        "select l.details from public.change_log l join public.staff s on s.id::text = l.record_id where s.email = 'promote.me@example.org' and l.action = 'changed'",
      );
      return rows[0]?.details;
    });
    expect(details).toEqual({ role: { from: "staff", to: "super_admin" } });
  });

  it("ordinary staff cannot add or change anyone", async () => {
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query("insert into public.staff (email, name) values ('sneaky@example.org', 'Sneaky')"),
      ),
    ).rejects.toThrow(/row-level security/);
    const changed = await db.asUser(STAFF, async (tx) => {
      const result = await tx.query("update public.staff set role = 'super_admin' where email = $1", [STAFF]);
      return result.affectedRows;
    });
    expect(changed).toBe(0);
  });

  it("nobody can change a staff member's email or delete a staff member", async () => {
    await expect(
      db.asUser(SUPER, (tx) => tx.query("update public.staff set email = 'x@example.org' where email = $1", [STAFF])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("delete from public.staff where email = $1", [STAFF])),
    ).rejects.toThrow(/permission denied/);
  });

  it("the last active super admin cannot be removed or demoted", async () => {
    // Make SUPER the only active super admin for this check.
    await db.asServer((tx) =>
      tx.query("update public.staff set active = false where role = 'super_admin' and email <> $1", [SUPER]),
    );
    await expect(
      db.asUser(SUPER, (tx) => tx.query("update public.staff set active = false where email = $1", [SUPER])),
    ).rejects.toThrow(/At least one active super admin/);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("update public.staff set role = 'staff' where email = $1", [SUPER])),
    ).rejects.toThrow(/At least one active super admin/);
    expect(await staffEmails(SUPER)).toContain(SUPER);
  });
});

describe("the change log", () => {
  it("only super admins can read it", async () => {
    const count = (email: string) =>
      db.asUser(email, async (tx) => (await tx.query("select id from public.change_log")).rows.length);
    expect(await count(SUPER)).toBeGreaterThan(0);
    expect(await count(STAFF)).toBe(0);
    expect(await count(STRANGER)).toBe(0);
  });

  it("nobody can write, edit or delete log entries directly", async () => {
    for (const sql of [
      "insert into public.change_log (changed_by, action, table_name, record_id) values ('me', 'added', 'staff', '1')",
      "update public.change_log set changed_by = 'someone else'",
      "delete from public.change_log",
    ]) {
      await expect(db.asUser(SUPER, (tx) => tx.query(sql))).rejects.toThrow(/permission denied/);
    }
  });
});

describe("who may get an account (sign-up hook)", () => {
  async function hook(email: string): Promise<unknown> {
    return db.asServer(async (tx) => {
      const { rows } = await tx.query<{ result: unknown }>(
        "select public.hook_before_user_created($1::jsonb) as result",
        [JSON.stringify({ user: { email } })],
      );
      return rows[0]?.result;
    });
  }

  it("lets active staff through", async () => {
    expect(await hook(STAFF)).toEqual({});
    expect(await hook("SUPER@example.org")).toEqual({});
  });

  it("refuses strangers and former staff", async () => {
    for (const email of [STRANGER, GONE, ""]) {
      expect(await hook(email)).toEqual({
        error: { http_code: 403, message: "This account is not on the Snehabandh staff list." },
      });
    }
  });

  it("cannot be called by visitors or signed-in people", async () => {
    await expect(
      db.asUser(STAFF, (tx) => tx.query("select public.hook_before_user_created('{}'::jsonb)")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("enquiries and visit requests", () => {
  // Staff read them on the inbox screens (rules in inboxAccess.test.ts);
  // former staff and signed-in strangers still see nothing.
  it("stay hidden from anyone who is not active staff", async () => {
    for (const email of [GONE, STRANGER]) {
      for (const table of ["enquiries", "visit_requests"]) {
        const rows = await db.asUser(email, async (tx) => (await tx.query(`select id from public.${table}`)).rows);
        expect(rows).toEqual([]);
      }
    }
  });
});

describe("the role checks", () => {
  it("always answer yes or no, never 'unknown'", async () => {
    const answers = async (email: string) =>
      db.asUser(email, async (tx) => {
        const { rows } = await tx.query<{ staff: boolean | null; super: boolean | null }>(
          "select public.is_staff() as staff, public.is_super_admin() as super",
        );
        return rows[0];
      });
    expect(await answers(STRANGER)).toEqual({ staff: false, super: false });
    expect(await answers(GONE)).toEqual({ staff: false, super: false });
    expect(await answers(STAFF)).toEqual({ staff: true, super: false });
    expect(await answers(SUPER)).toEqual({ staff: true, super: true });
  });
});
