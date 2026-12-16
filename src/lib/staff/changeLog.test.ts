import { describe, expect, it } from "vitest";
import { describeChange, type ChangeLogRow, type ChangeLogText } from "./changeLog";

const text: ChangeLogText = {
  actions: { added: "Added", changed: "Changed", removed: "Removed" },
  tables: { staff: "staff member" },
  fields: { name: "Name", email: "Email", role: "Role", active: "Access" },
  values: {
    role: { super_admin: "Super admin", staff: "Staff" },
    active: { true: "Can sign in", false: "Cannot sign in" },
  },
  hidden: "changed (personal details not shown)",
  empty: "–",
};

const base: ChangeLogRow = {
  id: "7",
  changed_at: "2026-12-13T14:10:00Z",
  changed_by: "owner@gmail.com",
  action: "added",
  table_name: "staff",
  record_id: "abc",
  details: {},
};

describe("change log sentences", () => {
  it("describes someone being added, in India time", () => {
    const entry = describeChange(
      { ...base, details: { name: "Asha Patil", email: "asha@gmail.com", role: "staff", active: true } },
      text,
    );
    expect(entry).toEqual({
      id: "7",
      when: "13 Dec 2026, 7:40 pm",
      who: "owner@gmail.com",
      summary: "Added staff member: Asha Patil",
      lines: ["Name: Asha Patil", "Email: asha@gmail.com", "Role: Staff", "Access: Can sign in"],
    });
  });

  it("describes a change from one value to another, using the person's current name", () => {
    const entry = describeChange(
      { ...base, action: "changed", details: { role: { from: "staff", to: "super_admin" }, active: { from: true, to: false } } },
      text,
      { abc: "Asha Patil" },
    );
    expect(entry.summary).toBe("Changed staff member: Asha Patil");
    expect(entry.lines).toEqual(["Role: Staff → Super admin", "Access: Can sign in → Cannot sign in"]);
  });

  it("never shows hidden personal details, and skips fields it has no words for", () => {
    const entry = describeChange(
      { ...base, action: "changed", details: { name: { hidden: true }, internal_flag: { from: 1, to: 2 } } },
      text,
    );
    expect(entry.lines).toEqual(["Name: changed (personal details not shown)"]);
    expect(entry.summary).toBe("Changed staff member: #abc");
  });

  it("uses wording for one table's field when there is some, and names from the caller", () => {
    const wording: ChangeLogText = {
      ...text,
      tables: { ...text.tables, rooms: "room" },
      fields: { ...text.fields, "rooms.room_type_id": "Room type" },
      values: { ...text.values, "rooms.active": { true: "In use", false: "Not in use" }, room_type_id: { t1: "Twin room" } },
    };
    const entry = describeChange(
      { ...base, action: "changed", table_name: "rooms", record_id: "r1", details: { active: { from: true, to: false }, room_type_id: { from: null, to: "t1" } } },
      wording,
      { r1: "Room 101" },
    );
    expect(entry.summary).toBe("Changed room: Room 101");
    expect(entry.lines).toEqual(["Access: In use → Not in use", "Room type: – → Twin room"]);
  });
});

describe("removals by the keeping period", () => {
  it("say what was removed and why, with no personal details", async () => {
    const { default: en } = await import("@/i18n/dictionaries/en.json");
    const c = en.admin.changes;
    const wording: ChangeLogText = {
      actions: c.actions,
      tables: c.tables,
      fields: c.fields,
      values: c.values,
      hidden: c.hidden,
      empty: c.emptyValue,
    };
    const entry = describeChange(
      {
        ...base,
        changed_by: "keeping-period",
        action: "removed",
        table_name: "enquiries",
        record_id: "e1",
        details: { reason: "keeping_period" },
      },
      wording,
    );
    expect(entry.summary).toBe("Removed enquiry: #e1");
    expect(entry.lines).toEqual(["Why: Kept for one year, then removed automatically"]);
  });
});
