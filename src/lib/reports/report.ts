import { z } from "zod";

// The monthly report as the database adds it up (monthly_report), and the
// small sums the Reports screen and download show on top of it.

const count = z.number().int().nonnegative();

const monthSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  nights_available: count,
  nights_short: count,
  nights_long: count,
  money_cash: count,
  money_upi: count,
  money_bank: count,
  money_online: count,
  enquiries: count,
  enquiries_booked: count,
  visits: count,
  volunteers_new: count,
  events_held: count,
});

export const reportSchema = z.object({
  months: z.array(monthSchema).length(12),
  active_volunteers: count,
});

export type ReportMonth = z.infer<typeof monthSchema>;
export type Report = z.infer<typeof reportSchema>;

export type MonthSummary = ReportMonth & {
  nightsBooked: number;
  /** Nights booked as a share of nights available; null when no bed was available. */
  bedsUsedPercent: number | null;
  moneyTotal: number;
  /** Share of the month's enquiries that became a booking; null when there were none. */
  bookedPercent: number | null;
};

const percent = (part: number, whole: number) => (whole === 0 ? null : Math.round((part / whole) * 100));

export function summarise(month: ReportMonth): MonthSummary {
  const nightsBooked = month.nights_short + month.nights_long;
  return {
    ...month,
    nightsBooked,
    bedsUsedPercent: percent(nightsBooked, month.nights_available),
    moneyTotal: month.money_cash + month.money_upi + month.money_bank + month.money_online,
    bookedPercent: percent(month.enquiries_booked, month.enquiries),
  };
}

const monthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** A month written as YYYY-MM, e.g. 2026-11. */
export function isMonth(value: string): boolean {
  return monthPattern.test(value);
}

/** The month a day falls in: 2026-12-17 becomes 2026-12. */
export function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** The month n months before (negative) or after this one. */
export function addMonths(month: string, n: number): string {
  const [year, m] = month.split("-").map(Number);
  const index = year * 12 + (m - 1) + n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** The months staff can choose, newest first: this month and the 23 before it. */
export function monthChoices(thisMonth: string): string[] {
  return Array.from({ length: 24 }, (_, i) => addMonths(thisMonth, -i));
}

/** The month to show: the one asked for if it is a real, not future, month; otherwise this month. */
export function chosenMonth(asked: string | undefined, thisMonth: string): string {
  return asked && isMonth(asked) && asked <= thisMonth && asked >= addMonths(thisMonth, -23) ? asked : thisMonth;
}

/** "November 2026". */
export function monthName(month: string): string {
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
}

/** One spreadsheet cell, quoted when it holds a comma, quote or line break. */
export function cell(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * The report as a spreadsheet file (CSV), one row per month, with the
 * column headings given (in the order of `columns`).
 */
export function reportCsv(report: Report, headings: Record<CsvColumn, string>): string {
  const rows = report.months.map(summarise).map((m) => columns.map((c) => cell(csvValue(m, c))).join(","));
  return [columns.map((c) => cell(headings[c])).join(","), ...rows].join("\r\n") + "\r\n";
}

export const columns = [
  "month",
  "nightsAvailable",
  "nightsShort",
  "nightsLong",
  "bedsUsedPercent",
  "moneyCash",
  "moneyUpi",
  "moneyBank",
  "moneyOnline",
  "moneyTotal",
  "enquiries",
  "enquiriesBooked",
  "visits",
  "volunteersNew",
  "eventsHeld",
] as const;
export type CsvColumn = (typeof columns)[number];

function csvValue(m: MonthSummary, c: CsvColumn): string | number | null {
  switch (c) {
    case "month": return m.month;
    case "nightsAvailable": return m.nights_available;
    case "nightsShort": return m.nights_short;
    case "nightsLong": return m.nights_long;
    case "bedsUsedPercent": return m.bedsUsedPercent;
    case "moneyCash": return m.money_cash;
    case "moneyUpi": return m.money_upi;
    case "moneyBank": return m.money_bank;
    case "moneyOnline": return m.money_online;
    case "moneyTotal": return m.moneyTotal;
    case "enquiries": return m.enquiries;
    case "enquiriesBooked": return m.enquiries_booked;
    case "visits": return m.visits;
    case "volunteersNew": return m.volunteers_new;
    case "eventsHeld": return m.events_held;
  }
}

/** Rows of cells as a spreadsheet file (CSV), Windows line ends as Excel expects. */
export function csvText(rows: (string | number | null)[][]): string {
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
