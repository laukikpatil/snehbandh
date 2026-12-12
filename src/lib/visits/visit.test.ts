import { describe, expect, it } from "vitest";
import { parseVisit, todayInIndia } from "./visit";

// 12 December 2026, 20:00 in London is already 13 December in India.
const NOW = new Date("2026-12-12T20:00:00Z");

const valid = {
  name: "Asha Kulkarni",
  phone: "+91 98765 43210",
  visitDate: "2026-12-20",
  timeOfDay: "morning",
  visitors: "2",
  consent: true,
};

describe("todayInIndia", () => {
  it("uses the date in India, not the server's own clock", () => {
    expect(todayInIndia(NOW)).toBe("2026-12-13");
    expect(todayInIndia(new Date("2026-12-12T10:00:00Z"))).toBe("2026-12-12");
  });
});

describe("parseVisit", () => {
  it("accepts a complete request and turns the number of visitors into a number", () => {
    expect(parseVisit(valid, NOW)).toEqual({ ok: true, visit: { ...valid, visitors: 2 } });
  });

  it("reports every missing field at once", () => {
    expect(parseVisit({}, NOW)).toEqual({
      ok: false,
      errors: {
        name: "required",
        phone: "required",
        visitDate: "dateInvalid",
        timeOfDay: "choose",
        visitors: "visitorsInvalid",
        consent: "consent",
      },
    });
  });

  it("accepts today (in India) but not yesterday", () => {
    expect(parseVisit({ ...valid, visitDate: "2026-12-13" }, NOW).ok).toBe(true);
    expect(parseVisit({ ...valid, visitDate: "2026-12-12" }, NOW)).toEqual({
      ok: false,
      errors: { visitDate: "datePast" },
    });
  });

  it("accepts dates up to a year ahead, not beyond", () => {
    expect(parseVisit({ ...valid, visitDate: "2027-12-13" }, NOW).ok).toBe(true);
    expect(parseVisit({ ...valid, visitDate: "2027-12-14" }, NOW)).toEqual({
      ok: false,
      errors: { visitDate: "dateTooFar" },
    });
  });

  it.each(["", "20/12/2026", "2027-02-31", "next week"])("rejects the date %j", (visitDate) => {
    expect(parseVisit({ ...valid, visitDate }, NOW)).toEqual({
      ok: false,
      errors: { visitDate: "dateInvalid" },
    });
  });

  it.each(["0", "11", "-1", "two", "1.5", ""])("rejects %j visitors", (visitors) => {
    expect(parseVisit({ ...valid, visitors }, NOW)).toEqual({
      ok: false,
      errors: { visitors: "visitorsInvalid" },
    });
  });

  it("accepts 1 to 10 visitors", () => {
    expect(parseVisit({ ...valid, visitors: "1" }, NOW).ok).toBe(true);
    expect(parseVisit({ ...valid, visitors: " 10 " }, NOW).ok).toBe(true);
  });

  it("only accepts the offered times of day", () => {
    expect(parseVisit({ ...valid, timeOfDay: "midnight" }, NOW)).toEqual({
      ok: false,
      errors: { timeOfDay: "choose" },
    });
  });

  it("requires the visitor to agree to be contacted", () => {
    expect(parseVisit({ ...valid, consent: false }, NOW)).toEqual({
      ok: false,
      errors: { consent: "consent" },
    });
  });
});
