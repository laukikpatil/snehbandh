import { describe, expect, it } from "vitest";
import { PAST_EVENTS_SHOWN, splitEvents, type PublicEvent } from "./events";

const event = (id: string, date: string, extra: Partial<PublicEvent> = {}): PublicEvent => ({
  id,
  title: `Event ${id}`,
  date,
  startTime: null,
  endTime: null,
  place: "Hall",
  description: "Fun.",
  cancelled: false,
  photo: null,
  ...extra,
});

describe("splitEvents", () => {
  it("counts today's events as still to come, soonest first, and lists past ones newest first", () => {
    const { upcoming, past } = splitEvents(
      [
        event("later", "2026-12-25"),
        event("today-evening", "2026-12-17", { startTime: "18:00" }),
        event("today-morning", "2026-12-17", { startTime: "09:00" }),
        event("old", "2026-10-01"),
        event("recent", "2026-12-16"),
      ],
      "2026-12-17",
    );
    expect(upcoming.map((e) => e.id)).toEqual(["today-morning", "today-evening", "later"]);
    expect(past.map((e) => e.id)).toEqual(["recent", "old"]);
  });

  it("shows a cancelled event only while it is still to come", () => {
    const { upcoming, past } = splitEvents(
      [event("off-soon", "2026-12-20", { cancelled: true }), event("off-before", "2026-12-01", { cancelled: true })],
      "2026-12-17",
    );
    expect(upcoming.map((e) => e.id)).toEqual(["off-soon"]);
    expect(past).toEqual([]);
  });

  it("keeps the past list short", () => {
    const many = Array.from({ length: PAST_EVENTS_SHOWN + 5 }, (_, i) => event(`p${i}`, `2026-01-${String(i + 1).padStart(2, "0")}`));
    expect(splitEvents(many, "2026-12-17").past).toHaveLength(PAST_EVENTS_SHOWN);
  });
});
