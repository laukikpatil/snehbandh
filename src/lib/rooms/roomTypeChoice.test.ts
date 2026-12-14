import { describe, expect, it } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import { choosePublicRoomTypes } from "./roomTypeChoice";

describe("room types shown to visitors", () => {
  it("shows the room types staff have added, with their prices", () => {
    const types = choosePublicRoomTypes(
      [{ id: "t1", name: "Twin room", description: "Two beds", from_per_day: 1200, from_per_month: null }],
      en,
    );
    expect(types).toEqual([
      { id: "t1", name: "Twin room", description: "Two beds", fromPerDay: 1200, fromPerMonth: null, placeholder: false },
    ]);
  });

  it("shows the marked placeholders until any exist, or if the database cannot be reached", () => {
    for (const rows of [[], null]) {
      const types = choosePublicRoomTypes(rows, en);
      expect(types.map((t) => t.id)).toEqual(["room1", "room2", "room3"]);
      expect(types.every((t) => t.placeholder)).toBe(true);
    }
  });
});
