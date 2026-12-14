import { describe, expect, it } from "vitest";
import { parseCancelReason, parsePayment } from "./paymentForm";

const TODAY = "2026-12-14";
const valid = {
  amount: "12,500",
  method: "upi",
  reference: " 123456789012 ",
  paidOn: "2026-12-14",
  payerName: "Anil Deshpande",
  covers: "",
};

describe("parsePayment", () => {
  it("accepts a complete payment and tidies it", () => {
    expect(parsePayment(valid, TODAY)).toEqual({
      ok: true,
      value: {
        amount: 12500,
        method: "upi",
        reference: "123456789012",
        paidOn: "2026-12-14",
        payerName: "Anil Deshpande",
        covers: null,
      },
    });
  });

  it("accepts amounts typed with a rupee sign or spaces", () => {
    const parsed = parsePayment({ ...valid, amount: "₹ 1,00,000" }, TODAY);
    expect(parsed.ok && parsed.value.amount).toBe(100000);
  });

  it("refuses zero, decimals, words and amounts over ten lakh", () => {
    for (const amount of ["0", "12.50", "twelve", "1000001", "-5"]) {
      expect(parsePayment({ ...valid, amount }, TODAY)).toEqual({ ok: false, errors: { amount: "amountInvalid" } });
    }
    expect(parsePayment({ ...valid, amount: "" }, TODAY)).toEqual({ ok: false, errors: { amount: "required" } });
  });

  it("needs a way of paying and a payer", () => {
    expect(parsePayment({ ...valid, method: "", payerName: "" }, TODAY)).toEqual({
      ok: false,
      errors: { method: "choose", payerName: "required" },
    });
  });

  it("refuses a payment dated after today", () => {
    expect(parsePayment({ ...valid, paidOn: "2026-12-15" }, TODAY)).toEqual({
      ok: false,
      errors: { paidOn: "paidInFuture" },
    });
    expect(parsePayment({ ...valid, paidOn: "2026-11-31" }, TODAY)).toEqual({
      ok: false,
      errors: { paidOn: "dateInvalid" },
    });
    expect(parsePayment({ ...valid, paidOn: "14/12/2026" }, TODAY)).toEqual({
      ok: false,
      errors: { paidOn: "dateInvalid" },
    });
  });

  it("limits the reference and what the payment is for", () => {
    expect(parsePayment({ ...valid, reference: "x".repeat(61), covers: "y".repeat(101) }, TODAY)).toEqual({
      ok: false,
      errors: { reference: "tooLong", covers: "tooLong" },
    });
  });
});

describe("parseCancelReason", () => {
  it("needs a short reason", () => {
    expect(parseCancelReason({ reason: " Wrong amount " })).toEqual({ ok: true, value: "Wrong amount" });
    expect(parseCancelReason({ reason: "" })).toEqual({ ok: false, errors: { reason: "required" } });
    expect(parseCancelReason({ reason: "no" })).toEqual({ ok: false, errors: { reason: "reasonTooShort" } });
    expect(parseCancelReason({ reason: "x".repeat(301) })).toEqual({ ok: false, errors: { reason: "tooLong" } });
  });
});
