import { describe, expect, it } from "vitest";
import { buildCalendar, calendarDays, summariseToday, type BedRow, type StayRow } from "./occupancy";

const beds: BedRow[] = [
  { id: "a", label: "A", roomLabel: "101", usable: true },
  { id: "b", label: "B", roomLabel: "101", usable: true },
  { id: "c", label: "A", roomLabel: "102", usable: false },
];

const stay = (over: Partial<StayRow>): StayRow => ({
  id: "s1",
  bedId: "a",
  guestName: "Kamala",
  arrival: "2026-12-14",
  departure: "2026-12-16",
  status: "reserved",
  ...over,
});

describe("occupancy calendar", () => {
  it("fills each night from arrival up to the night before departure", () => {
    const days = calendarDays("2026-12-13", 4);
    expect(days).toEqual(["2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16"]);
    const [rowA, rowB, rowC] = buildCalendar(beds, [stay({})], days);
    expect(rowA.cells.map((c) => c.kind)).toEqual(["free", "stay", "stay", "free"]);
    expect(rowA.cells[1]).toMatchObject({ starts: true, guestName: "Kamala" });
    expect(rowA.cells[2]).toMatchObject({ starts: false });
    expect(rowB.cells.every((c) => c.kind === "free")).toBe(true);
    expect(rowC.cells.every((c) => c.kind === "closed")).toBe(true);
  });

  it("shows an open long stay to the end, marks it as starting on the first day shown, and ignores cancelled stays", () => {
    const days = calendarDays("2026-12-20", 3);
    const [row] = buildCalendar(
      beds,
      [stay({ arrival: "2026-12-01", departure: null, status: "checked_in" }), stay({ id: "x", bedId: "b", status: "cancelled" })],
      days,
    );
    expect(row.cells.map((c) => c.kind)).toEqual(["stay", "stay", "stay"]);
    expect(row.cells[0]).toMatchObject({ starts: true });
  });
});

describe("today", () => {
  it("lists who is due to arrive and leave, and counts beds taken and free tonight", () => {
    const summary = summariseToday(
      beds,
      [
        stay({ id: "arriving", arrival: "2026-12-14" }),
        stay({ id: "late", bedId: "b", arrival: "2026-12-12", departure: "2026-12-18" }),
        stay({ id: "leaving", bedId: "b", arrival: "2026-12-10", departure: "2026-12-14", status: "checked_in" }),
        stay({ id: "gone", bedId: "b", arrival: "2026-12-01", departure: "2026-12-05", status: "checked_out" }),
      ],
      "2026-12-14",
    );
    expect(summary.arrivals.map((s) => s.id)).toEqual(["arriving", "late"]);
    expect(summary.departures.map((s) => s.id)).toEqual(["leaving"]);
    expect(summary.stayingTonight).toBe(2);
    expect(summary.freeTonight).toBe(0);
  });

  it("counts free beds only among beds that can be used", () => {
    expect(summariseToday(beds, [], "2026-12-14")).toMatchObject({ stayingTonight: 0, freeTonight: 2 });
  });
});
