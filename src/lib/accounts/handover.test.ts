import { describe, expect, it } from "vitest";
import {
  categoryTotals,
  entriesCsv,
  entryColumns,
  financialYearOf,
  handoverPeriod,
  periodChoices,
  photoNames,
  salariesCsv,
  salaryColumns,
  summaryCsv,
  type HandoverLine,
} from "./handover";

const line = (over: Partial<HandoverLine>): HandoverLine => ({
  line_date: "2026-11-03",
  account: "Cash box",
  source: "entry",
  amount: 100,
  category: "Donations received",
  party: null,
  description: "Gift",
  method: "cash",
  reference: null,
  bill_number: null,
  gst_amount: null,
  vendor_gstin: null,
  photo_path: null,
  recorded_by: "accounts@example.org",
  ...over,
});

const sources = {
  entry: "Money in",
  stay_payment: "Stay payments",
  bill_payment: "Bill payment",
  salary: "Salaries",
  advance: "Staff advances",
};

describe("handoverPeriod", () => {
  it("gives a finished month, or last month for anything else", () => {
    expect(handoverPeriod("2026-11", "2026-12")).toEqual({
      key: "2026-11",
      kind: "month",
      from: "2026-11-01",
      to: "2026-11-30",
      first: "2026-11",
    });
    expect(handoverPeriod("2024-02", "2026-12").to).toBe("2024-02-29");
    expect(handoverPeriod("2026-12", "2026-12").key).toBe("2026-11");
    expect(handoverPeriod("nonsense", "2027-01").key).toBe("2026-12");
    expect(handoverPeriod(undefined, "2027-01").to).toBe("2026-12-31");
  });

  it("gives a financial year, April to March, up to the current one", () => {
    expect(handoverPeriod("fy2026", "2026-12")).toMatchObject({ kind: "year", from: "2026-04-01", to: "2027-03-31" });
    expect(handoverPeriod("fy2027", "2026-12").key).toBe("2026-11");
    expect(financialYearOf("2027-03")).toBe(2026);
    expect(financialYearOf("2027-04")).toBe(2027);
  });

  it("offers the last 24 finished months and three financial years", () => {
    const choices = periodChoices("2026-12");
    expect(choices[0]).toBe("2026-11");
    expect(choices[23]).toBe("2024-12");
    expect(choices.slice(24)).toEqual(["fy2026", "fy2025", "fy2024"]);
  });
});

describe("photoNames", () => {
  it("names each photo once by day and vendor, numbering repeats, keeping Marathi names", () => {
    const names = photoNames([
      line({ photo_path: "a.jpg", party: "Sharma Stores", line_date: "2026-11-03" }),
      line({ photo_path: "a.jpg", party: "Sharma Stores", line_date: "2026-11-20" }),
      line({ photo_path: "b.jpg", party: "Sharma Stores", line_date: "2026-11-03" }),
      line({ photo_path: "c.jpg", party: "दूध डेअरी / Kagal", line_date: "2026-11-04" }),
      line({ photo_path: "d.jpg", party: "../..", line_date: "2026-11-05" }),
    ]);
    expect([...names.values()]).toEqual([
      "bills/2026-11-03 Sharma Stores.jpg",
      "bills/2026-11-03 Sharma Stores (2).jpg",
      "bills/2026-11-04 दूध डेअरी Kagal.jpg",
      "bills/2026-11-05 bill.jpg",
    ]);
  });
});

describe("entriesCsv", () => {
  it("writes one row per line with money in and out apart, and the photo's file name", () => {
    const words = {
      columns: Object.fromEntries(entryColumns.map((c) => [c, c])) as Record<(typeof entryColumns)[number], string>,
      sources,
      transfer: "Moved between accounts",
      methods: { cash: "Cash", bank: "Bank transfer" },
    };
    const lines = [
      line({ amount: 2500, party: "Ravi, Kagal" }),
      line({
        source: "bill_payment",
        amount: -1180,
        category: "Food and groceries",
        party: "Sharma Stores",
        method: "bank",
        bill_number: "B-12",
        gst_amount: 180,
        photo_path: "a.jpg",
      }),
      line({ amount: -500, category: null, description: "To bank" }),
    ];
    const csv = entriesCsv(lines, photoNames(lines), words).split("\r\n");
    expect(csv[0]).toBe(entryColumns.join(","));
    expect(csv[1]).toBe('2026-11-03,Cash box,Money in,Donations received,"Ravi, Kagal",Gift,2500,,Cash,,,,,,accounts@example.org');
    expect(csv[2]).toBe(
      "2026-11-03,Cash box,Bill payment,Food and groceries,Sharma Stores,Gift,,1180,Bank transfer,,B-12,180,,bills/2026-11-03 Sharma Stores.jpg,accounts@example.org",
    );
    expect(csv[3]).toContain("Moved between accounts");
  });
});

describe("categoryTotals and summaryCsv", () => {
  it("adds money in and out by category, leaving out moves between accounts", () => {
    const totals = categoryTotals(
      [
        line({ amount: 2500 }),
        line({ amount: 500 }),
        line({ source: "stay_payment", category: null, amount: 9000 }),
        line({ source: "salary", category: null, amount: -12000 }),
        line({ category: null, amount: -700 }),
      ],
      sources,
    );
    expect(totals).toEqual([
      { name: "Salaries", moneyIn: 0, moneyOut: 12000 },
      { name: "Stay payments", moneyIn: 9000, moneyOut: 0 },
      { name: "Donations received", moneyIn: 3000, moneyOut: 0 },
    ]);
    expect(summaryCsv(totals, { category: "Category", moneyIn: "In", moneyOut: "Out", total: "Total" }).split("\r\n")).toEqual([
      "Category,In,Out",
      "Salaries,0,12000",
      "Stay payments,9000,0",
      "Donations received,3000,0",
      "Total,12000,12000",
      "",
    ]);
  });
});

describe("salariesCsv", () => {
  it("writes each paid salary with its deductions", () => {
    const csv = salariesCsv(
      [
        {
          month: "2026-11-01",
          base: 15000,
          overtime: 0,
          leave_deduction: 500,
          pf: 1800,
          esi: 0,
          professional_tax: 200,
          tds: 0,
          advance_recovery: 1000,
          other_deduction: 0,
          net: 11500,
          paid_on: "2026-11-30",
          method: "bank",
          reference: null,
          employees: { name: "Sunita Pawar" },
        },
      ],
      { columns: Object.fromEntries(salaryColumns.map((c) => [c, c])) as Record<(typeof salaryColumns)[number], string>, methods: { bank: "Bank transfer" } },
    );
    expect(csv.split("\r\n")[1]).toBe("Sunita Pawar,2026-11,15000,0,500,1800,0,200,0,1000,0,11500,2026-11-30,Bank transfer,");
  });
});
