import { describe, expect, it } from "vitest";
import {
  addMonths,
  chosenMonth,
  columns,
  isMonth,
  monthChoices,
  monthName,
  reportCsv,
  summarise,
  type CsvColumn,
  type Report,
  type ReportMonth,
} from "./report";

const november: ReportMonth = {
  month: "2026-11",
  nights_available: 60,
  nights_short: 4,
  nights_long: 11,
  money_cash: 5000,
  money_upi: 3000,
  money_bank: 0,
  money_online: 1500,
  enquiries: 3,
  enquiries_booked: 1,
  visits: 1,
  volunteers_new: 1,
  events_held: 1,
};

const empty = (month: string): ReportMonth => ({
  ...november,
  month,
  nights_available: 0,
  nights_short: 0,
  nights_long: 0,
  money_cash: 0,
  money_upi: 0,
  money_online: 0,
  enquiries: 0,
  enquiries_booked: 0,
  visits: 0,
  volunteers_new: 0,
  events_held: 0,
});

describe("a month's summary", () => {
  it("adds up nights booked, the share of beds used, money and enquiries that became stays", () => {
    expect(summarise(november)).toMatchObject({
      nightsBooked: 15,
      bedsUsedPercent: 25,
      moneyTotal: 9500,
      bookedPercent: 33,
    });
  });

  it("shows no percentage when there were no beds or no enquiries, rather than dividing by zero", () => {
    expect(summarise(empty("2026-01"))).toMatchObject({ bedsUsedPercent: null, bookedPercent: null, moneyTotal: 0 });
  });
});

describe("choosing a month", () => {
  it("counts months across the turn of the year", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-11", -11)).toBe("2025-12");
  });

  it("offers this month and the 23 before it, newest first", () => {
    const choices = monthChoices("2026-12");
    expect(choices).toHaveLength(24);
    expect(choices[0]).toBe("2026-12");
    expect(choices[23]).toBe("2025-01");
  });

  it("shows this month unless a real past month in the list was asked for", () => {
    expect(chosenMonth("2026-11", "2026-12")).toBe("2026-11");
    expect(chosenMonth(undefined, "2026-12")).toBe("2026-12");
    expect(chosenMonth("2027-01", "2026-12")).toBe("2026-12");
    expect(chosenMonth("2024-12", "2026-12")).toBe("2026-12");
    expect(chosenMonth("2026-13", "2026-12")).toBe("2026-12");
    expect(isMonth("2026-1")).toBe(false);
  });

  it("names a month in words", () => {
    expect(monthName("2026-11")).toBe("November 2026");
  });
});

describe("the spreadsheet download", () => {
  it("has a heading row and one row per month, with empty cells for missing percentages", () => {
    const report: Report = {
      months: [...Array.from({ length: 11 }, (_, i) => empty(addMonths("2025-12", i))), november],
      active_volunteers: 1,
    };
    const headings = Object.fromEntries(columns.map((c) => [c, c === "month" ? "Month, India" : c])) as Record<
      CsvColumn,
      string
    >;
    const lines = reportCsv(report, headings).trimEnd().split("\r\n");
    expect(lines).toHaveLength(13);
    expect(lines[0].startsWith('"Month, India",nightsAvailable')).toBe(true);
    expect(lines[1]).toBe("2025-12,0,0,0,,0,0,0,0,0,0,0,0,0,0");
    expect(lines[12]).toBe("2026-11,60,4,11,25,5000,3000,0,1500,9500,3,1,1,1,1");
  });
});
