import { addDays } from "@/lib/dates";
import { lineKey } from "./balanceForms";

// Sorting a month of a bank account for checking: statement lines paired,
// set aside or still unpaired (with the recorded lines they could be paired
// with), and recorded lines that are on no statement line.

export type ViewStatementLine = {
  id: string;
  line_date: string;
  amount_paise: number;
  description: string;
  reference: string | null;
  matched_source: string | null;
  matched_id: string | null;
  set_aside_reason: string | null;
};

export type ViewBookLine = {
  line_date: string;
  amount: number;
  source: string;
  line_id?: string;
  description: string | null;
  party: string | null;
};

export type StatementView<S, B> = {
  paired: { line: S; book: B | null }[];
  setAside: S[];
  unpaired: { line: S; candidates: B[] }[];
  notOnStatement: B[];
};

const sameAmount = (paise: number, rupees: number) => Math.abs(rupees * 100 - paise) < 100;
const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/**
 * `statement` and `book` may reach beyond the month (so pairs across a month
 * end are known); only lines dated from `from` to `to` are listed. Candidates
 * are unpaired recorded lines of the same amount within 31 days, nearest first.
 */
export function statementView<S extends ViewStatementLine, B extends ViewBookLine>(
  statement: S[],
  book: B[],
  from: string,
  to: string,
): StatementView<S, B> {
  const keyOf = (b: B) => (b.line_id ? lineKey(b.source, b.line_id) : "");
  const byKey = new Map(book.map((b) => [keyOf(b), b]));
  const pairedKeys = new Set(
    statement.flatMap((s) => (s.matched_source && s.matched_id ? [lineKey(s.matched_source, s.matched_id)] : [])),
  );
  const free = book.filter((b) => b.line_id && !pairedKeys.has(keyOf(b)));
  const inMonth = (day: string) => day >= from && day <= to;
  const shown = statement.filter((s) => inMonth(s.line_date));

  return {
    paired: shown
      .filter((s) => s.matched_source && s.matched_id)
      .map((s) => ({ line: s, book: byKey.get(lineKey(s.matched_source!, s.matched_id!)) ?? null })),
    setAside: shown.filter((s) => s.set_aside_reason !== null),
    unpaired: shown
      .filter((s) => !s.matched_id && s.set_aside_reason === null)
      .map((s) => ({
        line: s,
        candidates: free
          .filter((b) => sameAmount(s.amount_paise, b.amount) && daysApart(b.line_date, s.line_date) <= 31)
          .sort((a, b) => daysApart(a.line_date, s.line_date) - daysApart(b.line_date, s.line_date)),
      })),
    notOnStatement: free.filter((b) => inMonth(b.line_date)),
  };
}

/** The days to read around a month: 35 before and after, so pairs across a month end are seen. */
export function viewWindow(from: string, to: string): { from: string; to: string } {
  return { from: addDays(from, -35), to: addDays(to, 35) };
}
