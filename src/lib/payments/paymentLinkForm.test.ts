import { describe, expect, it } from "vitest";
import { parseLinkRequest } from "./paymentLinkForm";

describe("parseLinkRequest", () => {
  it("accepts an amount written with ₹ and commas", () => {
    expect(parseLinkRequest({ amount: "₹12,500", covers: " December stay " })).toEqual({
      ok: true,
      value: { amount: 12500, covers: "December stay" },
    });
  });
  it("leaves out an empty 'what it covers'", () => {
    expect(parseLinkRequest({ amount: "500", covers: "" })).toEqual({ ok: true, value: { amount: 500, covers: null } });
  });
  it("refuses a missing, zero, fractional or too-large amount", () => {
    expect(parseLinkRequest({ amount: "", covers: "" })).toEqual({ ok: false, errors: { amount: "required" } });
    for (const amount of ["0", "12.50", "500001", "abc"]) {
      expect(parseLinkRequest({ amount, covers: "" })).toEqual({ ok: false, errors: { amount: "linkAmountInvalid" } });
    }
  });
  it("refuses a very long description", () => {
    expect(parseLinkRequest({ amount: "5", covers: "x".repeat(101) })).toEqual({ ok: false, errors: { covers: "tooLong" } });
  });
});
