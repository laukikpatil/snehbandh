import { describe, expect, it } from "vitest";
import { parseCashCount, parseClose, parsePairing } from "./balanceForms";

const TODAY = "2026-12-18";
const ID = "0b9f1c52-4f5e-4d27-9c11-3a2b1c0d9e8f";

describe("parseCashCount", () => {
  it("accepts a count, with or without a note, including an empty box", () => {
    expect(parseCashCount({ date: "2026-12-18", account: ID, counted: "₹4,500", note: "" }, TODAY)).toEqual({
      ok: true,
      value: { date: "2026-12-18", account: ID, counted: 4500, note: null },
    });
    expect(parseCashCount({ date: "2026-12-01", account: ID, counted: "0", note: "Box emptied into bank" }, TODAY)).toMatchObject({
      ok: true,
      value: { counted: 0, note: "Box emptied into bank" },
    });
  });

  it("refuses a future day, no cash box, a negative or unreadable amount, and a too-short note", () => {
    expect(parseCashCount({ date: "2026-12-19", account: "", counted: "-5", note: "ok" }, TODAY)).toEqual({
      ok: false,
      errors: { date: "dateInFuture", account: "choose", counted: "moneyInvalid", note: "tooShort" },
    });
    expect(parseCashCount({ date: "2026-12-18", account: ID, counted: "", note: "" }, TODAY)).toMatchObject({
      ok: false,
      errors: { counted: "required" },
    });
  });
});

describe("parsePairing", () => {
  it("reads a chosen recorded line", () => {
    expect(parsePairing({ line: `bill_payment:${ID}` })).toEqual({ ok: true, value: { source: "bill_payment", id: ID } });
  });

  it.each(["", "bill_payment", `refund:${ID}`, "entry:not-an-id", `entry:${ID}:x`])("refuses %j", (line) => {
    expect(parsePairing({ line })).toEqual({ ok: false, errors: { line: "choose" } });
  });
});

describe("parseClose", () => {
  it("needs the tick that says the month was checked", () => {
    expect(parseClose({ confirm: "yes" })).toEqual({ ok: true, value: true });
    expect(parseClose({ confirm: "" })).toEqual({ ok: false, errors: { confirm: "confirmClose" } });
    expect(parseClose({})).toEqual({ ok: false, errors: { confirm: "confirmClose" } });
  });
});
