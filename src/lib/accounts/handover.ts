import { z } from "zod";
import { addMonths, csvText, isMonth } from "@/lib/reports/report";

// The accountant's hand-over: which days it covers, the spreadsheets in it
// and the names of the bill photos beside them. The zip itself is made in
// the browser (zip.ts).

export const handoverLineSchema = z.object({
  line_date: z.string(),
  account: z.string(),
  source: z.enum(["entry", "stay_payment", "bill_payment", "salary", "advance"]),
  amount: z.number(),
  category: z.string().nullable(),
  party: z.string().nullable(),
  description: z.string().nullable(),
  method: z.string().nullable(),
  reference: z.string().nullable(),
  bill_number: z.string().nullable(),
  gst_amount: z.number().nullable(),
  vendor_gstin: z.string().nullable(),
  photo_path: z.string().nullable(),
  recorded_by: z.string().nullable(),
});
export type HandoverLine = z.infer<typeof handoverLineSchema>;
export type LineSource = HandoverLine["source"];

export type Period = { key: string; from: string; to: string; kind: "month" | "year"; first: string };

/** The financial year (April to March) a month falls in, by its first year: 2027-02 is in 2026. */
export function financialYearOf(month: string): number {
  const [year, m] = month.split("-").map(Number);
  return m >= 4 ? year : year - 1;
}

/** The last day of a month written YYYY-MM. */
export function monthEnd(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(Date.UTC(year, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

/**
 * The days a hand-over covers: a month ("2026-11") or a financial year
 * ("fy2026" is April 2026 to March 2027). Anything else, or a month still
 * running, gives last month.
 */
export function handoverPeriod(asked: string | undefined, thisMonth: string): Period {
  const fy = /^fy(\d{4})$/.exec(asked ?? "");
  if (fy && Number(fy[1]) <= financialYearOf(thisMonth) && Number(fy[1]) >= 2020) {
    const year = Number(fy[1]);
    return { key: `fy${year}`, kind: "year", from: `${year}-04-01`, to: `${year + 1}-03-31`, first: `${year}-04` };
  }
  const month = asked && isMonth(asked) && asked < thisMonth && asked >= "2020-01" ? asked : addMonths(thisMonth, -1);
  return { key: month, kind: "month", from: `${month}-01`, to: monthEnd(month), first: month };
}

/** The choices offered: the last 24 finished months, then this and the last two financial years. */
export function periodChoices(thisMonth: string): string[] {
  const months = Array.from({ length: 24 }, (_, i) => addMonths(thisMonth, -1 - i));
  const year = financialYearOf(thisMonth);
  return [...months, `fy${year}`, `fy${year - 1}`, `fy${year - 2}`];
}

const safe = (text: string) =>
  text
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\p{M} -]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40) || "bill";

/** A readable file name for each bill photo: "bills/2026-12-03 Sharma Stores.jpg", numbered when names repeat. */
export function photoNames(lines: HandoverLine[]): Map<string, string> {
  const names = new Map<string, string>();
  const used = new Set<string>();
  for (const line of lines) {
    if (!line.photo_path || names.has(line.photo_path)) continue;
    const base = `bills/${line.line_date} ${safe(line.party ?? "")}`;
    let name = `${base}.jpg`;
    for (let n = 2; used.has(name); n++) name = `${base} (${n}).jpg`;
    used.add(name);
    names.set(line.photo_path, name);
  }
  return names;
}

export const entryColumns = [
  "date",
  "account",
  "kind",
  "category",
  "party",
  "description",
  "moneyIn",
  "moneyOut",
  "method",
  "reference",
  "billNumber",
  "gst",
  "vendorGstin",
  "photo",
  "recordedBy",
] as const;

type Words = {
  columns: Record<(typeof entryColumns)[number], string>;
  sources: Record<LineSource, string>;
  transfer: string;
  methods: Record<string, string>;
};

const isTransfer = (l: HandoverLine) => l.source === "entry" && l.category === null;

/** Every line, one row each, money in and out in separate columns. */
export function entriesCsv(lines: HandoverLine[], photos: Map<string, string>, words: Words): string {
  const rows = lines.map((l) => [
    l.line_date,
    l.account,
    isTransfer(l) ? words.transfer : words.sources[l.source],
    l.category,
    l.party,
    l.description,
    l.amount > 0 ? l.amount : null,
    l.amount < 0 ? -l.amount : null,
    l.method ? (words.methods[l.method] ?? l.method) : null,
    l.reference,
    l.bill_number,
    l.gst_amount,
    l.vendor_gstin,
    l.photo_path ? (photos.get(l.photo_path) ?? null) : null,
    l.recorded_by,
  ]);
  return csvText([entryColumns.map((c) => words.columns[c]), ...rows]);
}

export type CategoryTotal = { name: string; moneyIn: number; moneyOut: number };

/**
 * Money in and out by category, largest first; moves between accounts are
 * left out. Lines without a category are named by where they come from
 * (stay payments, salaries, advances).
 */
export function categoryTotals(lines: HandoverLine[], sources: Record<LineSource, string>): CategoryTotal[] {
  const totals = new Map<string, CategoryTotal>();
  for (const l of lines) {
    if (isTransfer(l)) continue;
    const name = l.category ?? sources[l.source];
    const t = totals.get(name) ?? { name, moneyIn: 0, moneyOut: 0 };
    if (l.amount > 0) t.moneyIn += l.amount;
    else t.moneyOut -= l.amount;
    totals.set(name, t);
  }
  return [...totals.values()].sort((a, b) => b.moneyIn + b.moneyOut - (a.moneyIn + a.moneyOut) || a.name.localeCompare(b.name));
}

export function summaryCsv(totals: CategoryTotal[], headings: { category: string; moneyIn: string; moneyOut: string; total: string }): string {
  const sumIn = totals.reduce((n, t) => n + t.moneyIn, 0);
  const sumOut = totals.reduce((n, t) => n + t.moneyOut, 0);
  return csvText([
    [headings.category, headings.moneyIn, headings.moneyOut],
    ...totals.map((t) => [t.name, t.moneyIn, t.moneyOut]),
    [headings.total, sumIn, sumOut],
  ]);
}

export const salaryColumns = [
  "employee",
  "month",
  "base",
  "overtime",
  "leave",
  "pf",
  "esi",
  "professionalTax",
  "tds",
  "advanceRecovery",
  "otherDeduction",
  "net",
  "paidOn",
  "method",
  "reference",
] as const;

export const paidSalarySchema = z.object({
  month: z.string(),
  base: z.number(),
  overtime: z.number(),
  leave_deduction: z.number(),
  pf: z.number(),
  esi: z.number(),
  professional_tax: z.number(),
  tds: z.number(),
  advance_recovery: z.number(),
  other_deduction: z.number(),
  net: z.number(),
  paid_on: z.string(),
  method: z.string(),
  reference: z.string().nullable(),
  employees: z.object({ name: z.string() }),
});
export type PaidSalary = z.infer<typeof paidSalarySchema>;

export function salariesCsv(
  salaries: PaidSalary[],
  words: { columns: Record<(typeof salaryColumns)[number], string>; methods: Record<string, string> },
): string {
  const rows = salaries.map((s) => [
    s.employees.name,
    s.month.slice(0, 7),
    s.base,
    s.overtime,
    s.leave_deduction,
    s.pf,
    s.esi,
    s.professional_tax,
    s.tds,
    s.advance_recovery,
    s.other_deduction,
    s.net,
    s.paid_on,
    words.methods[s.method] ?? s.method,
    s.reference,
  ]);
  return csvText([salaryColumns.map((c) => words.columns[c]), ...rows]);
}
