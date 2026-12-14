import { describe, expect, it } from "vitest";
import { addDays, dateTimeInIndia, longDate, plainDate, shortDate, todayInIndia } from "./dates";

describe("dates", () => {
  it("writes a date out in full", () => {
    expect(longDate("2026-12-20")).toBe("Sunday, 20 December 2026");
  });

  it("shows a moment in India time, whatever the server's time zone", () => {
    expect(dateTimeInIndia("2026-12-13T14:10:00Z")).toBe("13 Dec 2026, 7:40 pm");
    expect(dateTimeInIndia("2026-12-13T20:00:00Z")).toBe("14 Dec 2026, 1:30 am");
  });
});

describe("India dates", () => {
  it("gives today's date in India, which can differ from the date in London", () => {
    expect(todayInIndia(new Date("2026-12-14T20:00:00Z"))).toBe("2026-12-15");
    expect(todayInIndia(new Date("2026-12-14T10:00:00Z"))).toBe("2026-12-14");
  });

  it("moves dates across months and years", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("writes short dates", () => {
    expect(shortDate("2026-12-14")).toBe("Mon, 14 Dec");
  });
});

describe("plainDate", () => {
  it("writes the day, month and year for receipts", () => {
    expect(plainDate("2026-12-04")).toBe("4 December 2026");
  });
});
