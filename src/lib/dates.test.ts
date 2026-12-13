import { describe, expect, it } from "vitest";
import { dateTimeInIndia, longDate } from "./dates";

describe("dates", () => {
  it("writes a date out in full", () => {
    expect(longDate("2026-12-20")).toBe("Sunday, 20 December 2026");
  });

  it("shows a moment in India time, whatever the server's time zone", () => {
    expect(dateTimeInIndia("2026-12-13T14:10:00Z")).toBe("13 Dec 2026, 7:40 pm");
    expect(dateTimeInIndia("2026-12-13T20:00:00Z")).toBe("14 Dec 2026, 1:30 am");
  });
});
