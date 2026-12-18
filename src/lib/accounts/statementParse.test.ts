import { describe, expect, it } from "vitest";
import { csvRows, looksLikeExcel, parseStatement, statementDate, statementPaise } from "./statementParse";

describe("statementDate", () => {
  it.each([
    ["31/12/2026", "2026-12-31"],
    ["01-02-26", "2026-02-01"],
    ["5.3.2026", "2026-03-05"],
    ["2026-12-31", "2026-12-31"],
    ["07-Dec-2026", "2026-12-07"],
    ["7 Dec 2026", "2026-12-07"],
    ["07 December, 2026", "2026-12-07"],
    ["31/12/2026 10:42:11", "2026-12-31"],
  ])("reads %s day first", (text, day) => {
    expect(statementDate(text)).toBe(day);
  });

  it.each(["31/02/2026", "Opening balance", "", "12/31/2026"])("refuses %s", (text) => {
    expect(statementDate(text)).toBeNull();
  });
});

describe("statementPaise", () => {
  it.each([
    ["1,234.50", 123450],
    ["₹ 17.7", 1770],
    ["-50", -5000],
    ["(50.00)", -5000],
    ["2,000.00 Dr", -200000],
    ["2,000.00 Cr", 200000],
    ["INR 99", 9900],
  ])("reads %s", (text, paise) => {
    expect(statementPaise(text)).toBe(paise);
  });

  it.each(["", "abc", "1.234", "--"])("refuses %s", (text) => {
    expect(statementPaise(text)).toBeNull();
  });
});

describe("csvRows", () => {
  it("keeps commas and quotes inside quoted cells and drops blank rows", () => {
    expect(csvRows('\uFEFFa,"b, c","say ""hi"""\r\n\r\n1,2,3\n')).toEqual([
      ["a", "b, c", 'say "hi"'],
      ["1", "2", "3"],
    ]);
  });

  it("reads tab- and semicolon-separated files", () => {
    expect(csvRows("a\tb\n1\t2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
    expect(csvRows("a;b\n1;2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("parseStatement", () => {
  it("reads a statement with debit and credit columns, skipping the bank's notes", () => {
    const text = [
      "Account Name:,SNEHABANDH TRUST",
      "Account Number:,XXXXXXXX1234",
      "",
      "Txn Date,Value Date,Description,Ref No./Cheque No.,Debit,Credit,Balance",
      '01/12/2026,01/12/2026,"UPI/DONATION/RAVI",UPI123,,"2,500.00","12,500.00"',
      "03/12/2026,03/12/2026,SMS CHARGES,,17.70,,12482.30",
      "Total,,,,17.70,2500.00,",
    ].join("\n");
    expect(parseStatement(text)).toEqual({
      ok: true,
      lines: [
        { date: "2026-12-01", amountPaise: 250000, description: "UPI/DONATION/RAVI", reference: "UPI123", balancePaise: 1250000 },
        { date: "2026-12-03", amountPaise: -1770, description: "SMS CHARGES", reference: null, balancePaise: 1248230 },
      ],
    });
  });

  it("reads a statement with one amount column and a Dr/Cr column", () => {
    const text = [
      "Date,Narration,Chq./Ref.No.,Amount,Dr/Cr,Balance",
      "05-Dec-2026,NEFT GROCERY STORE,N123,4500.00,DR,8000.00 CR",
      "06-Dec-2026,CASH DEPOSIT,,1000,CR,9000.00 CR",
    ].join("\n");
    const result = parseStatement(text);
    expect(result.ok && result.lines.map((l) => [l.date, l.amountPaise, l.balancePaise])).toEqual([
      ["2026-12-05", -450000, 800000],
      ["2026-12-06", 100000, 900000],
    ]);
  });

  it("explains a file without the columns it needs, or without any lines", () => {
    expect(parseStatement("Name,Phone\nRavi,98")).toEqual({ ok: false, error: "statementColumns" });
    expect(parseStatement("")).toEqual({ ok: false, error: "statementEmpty" });
    expect(parseStatement("Date,Narration,Debit,Credit\nTotal,,0,0")).toEqual({ ok: false, error: "statementEmpty" });
  });
});

describe("looksLikeExcel", () => {
  it("spots Excel workbooks, old and new", () => {
    expect(looksLikeExcel(new Uint8Array([0x50, 0x4b, 3, 4]))).toBe(true);
    expect(looksLikeExcel(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toBe(true);
    expect(looksLikeExcel(new TextEncoder().encode("Date,Narration"))).toBe(false);
  });
});
