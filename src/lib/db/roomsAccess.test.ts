import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/test/testDatabase";

// Who may see and change room types, rooms and beds
// (supabase/migrations/*_rooms_and_beds.sql).

let db: TestDatabase;
let typeId = "";
let roomId = "";

const SUPER = "super@example.org";
const STAFF = "staff@example.org";

beforeAll(async () => {
  db = await createTestDatabase();
  await db.asServer(async (tx) => {
    await tx.query(
      `insert into public.staff (email, name, role) values ($1, 'Super Admin', 'super_admin'), ($2, 'Staff Member', 'staff')`,
      [SUPER, STAFF],
    );
    await tx.query("insert into public.facilities (id, name) values ('other', 'Another home')");
  });
  typeId = await db.asUser(SUPER, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      "insert into public.room_types (facility_id, name, from_per_day) values ('kagal', 'Twin room', 1200) returning id",
    );
    return rows[0].id;
  });
  roomId = await db.asUser(SUPER, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      "insert into public.rooms (facility_id, room_type_id, label) values ('kagal', $1, '101') returning id",
      [typeId],
    );
    await tx.query("insert into public.beds (room_id, label) values ($1, 'A'), ($1, 'B')", [rows[0].id]);
    return rows[0].id;
  });
}, 30_000);

afterAll(() => db.close());

describe("the public website", () => {
  it("can read active room types and their prices, but nothing else", async () => {
    const rows = await db.asAnon(async (tx) => {
      const { rows } = await tx.query("select id, name, description, from_per_day, from_per_month from public.room_types");
      return rows;
    });
    expect(rows).toEqual([
      { id: typeId, name: "Twin room", description: "", from_per_day: 1200, from_per_month: null },
    ]);
    for (const sql of ["select active from public.room_types", "select * from public.rooms", "select * from public.beds"]) {
      await expect(db.asAnon((tx) => tx.query(sql))).rejects.toThrow(/permission denied/);
    }
  });

  it("no longer sees a room type once it is hidden", async () => {
    const hidden = await db.asUser(SUPER, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.room_types (facility_id, name, active) values ('kagal', 'Old type', false) returning id",
      );
      return rows[0].id;
    });
    const ids = await db.asAnon(async (tx) => (await tx.query<{ id: string }>("select id from public.room_types")).rows.map((r) => r.id));
    expect(ids).not.toContain(hidden);
  });
});

describe("staff", () => {
  it("can see rooms and beds", async () => {
    const beds = await db.asUser(STAFF, async (tx) =>
      (await tx.query("select label from public.beds where room_id = $1 order by label", [roomId])).rows,
    );
    expect(beds).toEqual([{ label: "A" }, { label: "B" }]);
  });

  it("can mark a room as under maintenance, and it is logged", async () => {
    await db.asUser(STAFF, (tx) => tx.query("update public.rooms set status = 'maintenance' where id = $1", [roomId]));
    const log = await db.asServer(async (tx) =>
      (await tx.query("select changed_by, details from public.change_log where table_name = 'rooms' and action = 'changed'")).rows,
    );
    expect(log).toContainEqual({ changed_by: STAFF, details: { status: { from: "available", to: "maintenance" } } });
    await db.asUser(STAFF, (tx) => tx.query("update public.rooms set status = 'available' where id = $1", [roomId]));
  });

  it("cannot rename rooms, change prices, or add rooms and beds", async () => {
    await expect(
      db.asUser(STAFF, (tx) => tx.query("update public.rooms set label = '999' where id = $1", [roomId])),
    ).rejects.toThrow(/Only super admins/);
    const changed = await db.asUser(STAFF, async (tx) =>
      (await tx.query("update public.room_types set from_per_day = 1 where id = $1", [typeId])).affectedRows,
    );
    expect(changed).toBe(0);
    await expect(
      db.asUser(STAFF, (tx) =>
        tx.query("insert into public.rooms (facility_id, room_type_id, label) values ('kagal', $1, '102')", [typeId]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      db.asUser(STAFF, (tx) => tx.query("insert into public.beds (room_id, label) values ($1, 'C')", [roomId])),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("super admins", () => {
  it("can change prices, and the change log shows from and to", async () => {
    await db.asUser(SUPER, (tx) => tx.query("update public.room_types set from_per_day = 1500 where id = $1", [typeId]));
    const details = await db.asServer(async (tx) =>
      (await tx.query<{ details: unknown }>(
        "select details from public.change_log where table_name = 'room_types' and action = 'changed' and record_id = $1",
        [typeId],
      )).rows.map((r) => r.details),
    );
    expect(details).toContainEqual({ from_per_day: { from: 1200, to: 1500 } });
  });

  it("cannot give two rooms the same number in one home, or put a room in another home's type", async () => {
    await expect(
      db.asUser(SUPER, (tx) =>
        tx.query("insert into public.rooms (facility_id, room_type_id, label) values ('kagal', $1, '101')", [typeId]),
      ),
    ).rejects.toThrow(/duplicate key/);
    await expect(
      db.asUser(SUPER, (tx) =>
        tx.query("insert into public.rooms (facility_id, room_type_id, label) values ('other', $1, '101')", [typeId]),
      ),
    ).rejects.toThrow(/another facility/);
  });

  it("can take a bed out of use but nobody can delete rooms or beds", async () => {
    await db.asUser(SUPER, (tx) => tx.query("update public.beds set active = false where room_id = $1 and label = 'B'", [roomId]));
    for (const sql of ["delete from public.beds", "delete from public.rooms", "delete from public.room_types"]) {
      await expect(db.asUser(SUPER, (tx) => tx.query(sql))).rejects.toThrow(/permission denied/);
    }
  });

  it("cannot set impossible values", async () => {
    await expect(
      db.asUser(SUPER, (tx) => tx.query("update public.room_types set from_per_day = -5 where id = $1", [typeId])),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.asUser(SUPER, (tx) => tx.query("insert into public.beds (room_id, label) values ($1, 'bed one')", [roomId])),
    ).rejects.toThrow(/check constraint/);
  });
});

describe("saving a room and its beds in one step", () => {
  const activeBeds = (id: string) =>
    db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ label: string }>(
        "select label from public.beds where room_id = $1 and active order by label",
        [id],
      );
      return rows.map((row) => row.label).join("");
    });
  const save = (email: string, id: string | null, label: string, beds: number) =>
    db.asUser(email, async (tx) => {
      const { rows } = await tx.query<{ id: string }>("select public.save_room($1, $2, $3, $4) as id", [
        id,
        typeId,
        label,
        beds,
      ]);
      return rows[0].id;
    });

  it("adds a room with its beds, then changes the number of beds without deleting any", async () => {
    const id = await save(SUPER, null, "201", 3);
    expect(await activeBeds(id)).toBe("ABC");
    await save(SUPER, id, "201", 1);
    expect(await activeBeds(id)).toBe("A");
    await save(SUPER, id, "201", 2);
    expect(await activeBeds(id)).toBe("AB");
    const all = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ n: number }>("select count(*)::int as n from public.beds where room_id = $1", [id]);
      return rows[0].n;
    });
    expect(all).toBe(3);
  });

  it("refuses ordinary staff, the public, and impossible bed numbers", async () => {
    await expect(save(STAFF, null, "301", 1)).rejects.toThrow(/Only super admins/);
    await expect(save("stranger@example.org", null, "302", 1)).rejects.toThrow(/Only super admins/);
    await expect(
      db.asAnon((tx) => tx.query("select public.save_room(null, $1, '302', 1)", [typeId])),
    ).rejects.toThrow(/permission denied/);
    await expect(save(SUPER, null, "303", 0)).rejects.toThrow(/1 to 6 beds/);
    await expect(save(SUPER, null, "304", 7)).rejects.toThrow(/1 to 6 beds/);
  });

  it("leaves nothing half-saved when the room number is taken", async () => {
    await expect(save(SUPER, null, "101", 2)).rejects.toThrow(/duplicate key/);
    const count = await db.asUser(STAFF, async (tx) => {
      const { rows } = await tx.query<{ n: number }>("select count(*)::int as n from public.rooms where label = '101'");
      return rows[0].n;
    });
    expect(count).toBe(1);
  });
});
