// Reading a bank statement saved as a CSV file from the bank's website.
// Banks lay their files out differently, so the heading row is found by its
// words (date, narration, debit, credit, amount, balance...). Days are read
// day first, as Indian banks write them. Amounts are kept in paise.

export type StatementLine = {
  date: string;
  amountPaise: number;
  description: string;
  reference: string | null;
  balancePaise: number | null;
};

export type StatementResult =
  | { ok: true; lines: StatementLine[] }
  | { ok: false; error: "statementColumns" | "statementEmpty" | "statementExcel" };

/** True when the file is an Excel workbook rather than a CSV file. */
export function looksLikeExcel(bytes: Uint8Array): boolean {
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const oldExcel = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  return zip || oldExcel;
}

/** Splits CSV text into rows of cells, honouring quotes. */
export function csvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [",", ";", "\t"].reduce((best, d) =>
    firstLine.split(d).length > firstLine.split(best).length ? d : best,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ""));
}

const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** A bank's day (31/12/2026, 31-12-26, 31-Dec-2026, 2026-12-31...) as YYYY-MM-DD, or null. */
export function statementDate(value: string): string | null {
  const text = value.trim().split(/\s+\d{1,2}:\d{2}/)[0].trim();
  let day: number;
  let month: number;
  let year: number;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (m) {
    [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else if ((m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(text))) {
    [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else if ((m = /^(\d{1,2})[\s\-/]([A-Za-z]{3})[A-Za-z]*[\s\-/,]+(\d{2}|\d{4})$/.exec(text))) {
    day = Number(m[1]);
    month = months.indexOf(m[2].toLowerCase()) + 1;
    year = Number(m[3]);
  } else return null;
  if (year < 100) year += 2000;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (month < 1 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * An amount in paise, or null when the cell is empty or not a number.
 * "1,234.50" is 123450; "(50.00)" and "-50" are -5000; a trailing "Dr" makes
 * it negative and "Cr" keeps it positive.
 */
export function statementPaise(value: string): number | null {
  let text = value.replace(/[₹,\s]|INR|Rs\.?/gi, "");
  let sign = 1;
  const mark = /(cr|dr)\.?$/i.exec(text);
  if (mark) {
    if (mark[1].toLowerCase() === "dr") sign = -1;
    text = text.slice(0, mark.index);
  }
  if (/^\(.*\)$/.test(text)) {
    sign = -sign;
    text = text.slice(1, -1);
  }
  if (text.startsWith("-")) {
    sign = -sign;
    text = text.slice(1);
  }
  const m = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) return null;
  return sign * (Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0")));
}

type Columns = {
  date: number;
  description: number;
  reference: number;
  debit: number;
  credit: number;
  amount: number;
  type: number;
  balance: number;
};

const words = (cell: string) => cell.toLowerCase().replace(/[^a-z/]+/g, " ").trim();

function findColumns(row: string[]): Columns | null {
  const heads = row.map(words);
  const find = (test: (h: string) => boolean) => heads.findIndex(test);
  const columns: Columns = {
    date: find((h) => /\bdate\b/.test(h) && !/value/.test(h)),
    description: find((h) => /narration|description|particulars|remarks|details/.test(h)),
    reference: find((h) => /\bref|cheque|chq|utr/.test(h)),
    debit: find((h) => /debit|withdrawal|paid out|^dr$/.test(h)),
    credit: find((h) => /credit|deposit|paid in|^cr$/.test(h)),
    amount: find((h) => /amount/.test(h) && !/debit|credit|withdrawal|deposit/.test(h)),
    type: find((h) => /^(type|dr\/cr|cr\/dr|debit\/credit|credit\/debit)$/.test(h)),
    balance: find((h) => /balance/.test(h)),
  };
  if (columns.date < 0) columns.date = find((h) => /\bdate\b/.test(h));
  const hasMoney = (columns.debit >= 0 && columns.credit >= 0) || columns.amount >= 0;
  return columns.date >= 0 && columns.description >= 0 && hasMoney ? columns : null;
}

function lineFrom(row: string[], c: Columns): StatementLine | null {
  const at = (i: number) => (i >= 0 ? (row[i] ?? "") : "");
  const date = statementDate(at(c.date));
  if (!date) return null;
  let amount: number | null;
  if (c.debit >= 0 && c.credit >= 0) {
    const out = statementPaise(at(c.debit));
    const inn = statementPaise(at(c.credit));
    if (out === null && inn === null) return null;
    amount = (inn ?? 0) - Math.abs(out ?? 0);
  } else {
    amount = statementPaise(at(c.amount));
    if (amount !== null && c.type >= 0 && /^d/i.test(at(c.type))) amount = -Math.abs(amount);
  }
  if (!amount) return null;
  const description = at(c.description).replace(/\s+/g, " ").slice(0, 300) || "-";
  const reference = at(c.reference).slice(0, 60) || null;
  return { date, amountPaise: amount, description, reference, balancePaise: statementPaise(at(c.balance)) };
}

/** The money lines of a statement; summary and blank rows are left out. */
export function parseStatement(text: string): StatementResult {
  const rows = csvRows(text);
  const headingAt = rows.slice(0, 40).findIndex((r) => findColumns(r) !== null);
  if (headingAt < 0) return { ok: false, error: rows.length === 0 ? "statementEmpty" : "statementColumns" };
  const columns = findColumns(rows[headingAt])!;
  const lines = rows
    .slice(headingAt + 1)
    .map((r) => lineFrom(r, columns))
    .filter((l): l is StatementLine => l !== null);
  return lines.length === 0 ? { ok: false, error: "statementEmpty" } : { ok: true, lines };
}
