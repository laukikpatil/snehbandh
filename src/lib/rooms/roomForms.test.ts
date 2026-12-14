import { describe, expect, it } from "vitest";
import { parseRoom, parseRoomType } from "./roomForms";

const TYPE_ID = "6f1c2b8e-4a5d-4e3f-9b2a-1c0d9e8f7a6b";

describe("room type form", () => {
  it("accepts prices written with commas or a rupee sign, and blank prices", () => {
    expect(
      parseRoomType({ name: " Twin room ", description: "", fromPerDay: "₹1,200", fromPerMonth: "", sortOrder: "", active: "yes" }),
    ).toEqual({
      ok: true,
      value: { name: "Twin room", description: "", fromPerDay: 1200, fromPerMonth: null, sortOrder: 0, active: true },
    });
  });

  it("names each problem", () => {
    expect(
      parseRoomType({ name: "A", description: "x".repeat(501), fromPerDay: "12.50", fromPerMonth: "99999999", sortOrder: "first" }),
    ).toEqual({
      ok: false,
      errors: {
        name: "nameTooShort",
        description: "tooLong",
        fromPerDay: "priceInvalid",
        fromPerMonth: "priceInvalid",
        sortOrder: "orderInvalid",
      },
    });
    expect(parseRoomType({ name: "", description: "", fromPerDay: "", fromPerMonth: "", sortOrder: "" })).toMatchObject({
      ok: false,
      errors: { name: "required" },
    });
  });

  it("treats a missing tick as 'hidden from visitors'", () => {
    const result = parseRoomType({ name: "Single", description: "", fromPerDay: "", fromPerMonth: "", sortOrder: "2" });
    expect(result).toMatchObject({ ok: true, value: { active: false, sortOrder: 2 } });
  });
});

describe("room form", () => {
  it("accepts a room number, a type and 1 to 6 beds", () => {
    expect(parseRoom({ label: " 101 ", roomTypeId: TYPE_ID, beds: "2", active: "yes" })).toEqual({
      ok: true,
      value: { label: "101", roomTypeId: TYPE_ID, beds: 2, active: true },
    });
  });

  it("names each problem", () => {
    expect(parseRoom({ label: "", roomTypeId: "", beds: "7" })).toEqual({
      ok: false,
      errors: { label: "required", roomTypeId: "choose", beds: "bedsInvalid" },
    });
    expect(parseRoom({ label: "x".repeat(21), roomTypeId: TYPE_ID, beds: "0" })).toMatchObject({
      ok: false,
      errors: { label: "tooLong", beds: "bedsInvalid" },
    });
  });
});
