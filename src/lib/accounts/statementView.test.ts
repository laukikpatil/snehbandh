import { describe, expect, it } from "vitest";
import { statementView, viewWindow, type ViewBookLine, type ViewStatementLine } from "./statementView";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const D = "44444444-4444-4444-8444-444444444444";

const s = (over: Partial<ViewStatementLine>): ViewStatementLine => ({
  id: "s1",
  line_date: "2026-11-10",
  amount_paise: 250000,
  description: "UPI",
  reference: null,
  matched_source: null,
  matched_id: null,
  set_aside_reason: null,
  ...over,
});
const b = (over: Partial<ViewBookLine>): ViewBookLine => ({
  line_date: "2026-11-09",
  amount: 2500,
  source: "entry",
  line_id: A,
  description: "Donation",
  party: null,
  ...over,
});

describe("statementView", () => {
  it("sorts a month into paired, set aside, unpaired with candidates, and not on the statement", () => {
    const book = [
      b({ line_id: A }),
      b({ line_id: B, amount: 18, line_date: "2026-11-30", source: "bill_payment" }),
      b({ line_id: C, amount: 18, line_date: "2026-09-01", source: "bill_payment" }),
      b({ line_id: D, amount: 900, line_date: "2026-11-20" }),
    ];
    const statement = [
      s({ id: "paired", matched_source: "entry", matched_id: A }),
      s({ id: "aside", amount_paise: 50000, set_aside_reason: "Sent back by the bank" }),
      s({ id: "charges", amount_paise: -1770, line_date: "2026-11-28" }),
      s({ id: "nextMonth", line_date: "2026-12-02", amount_paise: 90000 }),
    ];
    const view = statementView(statement, book, "2026-11-01", "2026-11-30");
    expect(view.paired.map((p) => [p.line.id, p.book?.line_id])).toEqual([["paired", A]]);
    expect(view.setAside.map((l) => l.id)).toEqual(["aside"]);
    // A bank charge (money out) is never offered recorded money in of the same size.
    expect(view.unpaired.map((u) => [u.line.id, u.candidates.map((c) => c.line_id)])).toEqual([["charges", []]]);
    expect(view.notOnStatement.map((l) => l.line_id)).toEqual([B, D]);
  });

  it("offers recorded money out for money out, nearest day first", () => {
    const book = [
      b({ line_id: B, amount: -18, line_date: "2026-11-01" }),
      b({ line_id: C, amount: -18, line_date: "2026-11-27" }),
      b({ line_id: D, amount: 18, line_date: "2026-11-28" }),
    ];
    const view = statementView([s({ amount_paise: -1770, line_date: "2026-11-28" })], book, "2026-11-01", "2026-11-30");
    expect(view.unpaired[0].candidates.map((c) => c.line_id)).toEqual([C, B]);
  });

  it("never offers a recorded line already paired, even with a line in another month", () => {
    const view = statementView(
      [s({ id: "oct", line_date: "2026-10-31", matched_source: "entry", matched_id: A }), s({ id: "nov" })],
      [b({ line_id: A, line_date: "2026-11-01" })],
      "2026-11-01",
      "2026-11-30",
    );
    expect(view.unpaired[0].candidates).toEqual([]);
    expect(view.notOnStatement).toEqual([]);
  });
});

describe("viewWindow", () => {
  it("reaches 35 days either side", () => {
    expect(viewWindow("2026-11-01", "2026-11-30")).toEqual({ from: "2026-09-27", to: "2027-01-04" });
  });
});
