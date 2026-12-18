import { describe, expect, it } from "vitest";
import { billProgress, looksLikeSameBill, parseBill, parseBillPayment, parseSubmission } from "./billForms";

const today = "2026-12-18";
const bill = {
  vendor: "Kagal Kirana Stores",
  billNumber: "",
  billDate: "2026-12-10",
  dueDate: "",
  category: "cat-1",
  description: "Groceries for the week",
  amount: "2,400",
  gstAmount: "",
  gstin: "",
  paidNow: "no",
};

describe("parseBill", () => {
  it("accepts an unpaid bill and leaves the blank extras out", () => {
    const parsed = parseBill(bill, today);
    expect(parsed).toMatchObject({
      ok: true,
      value: { amount: 2400, billNumber: null, dueDate: null, gstAmount: null, gstin: null, payment: null, sameAnyway: false },
    });
  });

  it("needs how and from where an expense paid now was paid", () => {
    const parsed = parseBill({ ...bill, paidNow: "yes" }, today);
    expect(parsed).toEqual({ ok: false, errors: { paidOn: "required", account: "choose", method: "choose" } });
    const paid = parseBill({ ...bill, paidNow: "yes", paidOn: today, account: "acc-1", method: "cash", reference: "" }, today);
    expect(paid).toMatchObject({ ok: true, value: { payment: { paidOn: today, account: "acc-1", method: "cash", reference: null } } });
  });

  it("asks whether it is paid, and refuses future dates", () => {
    expect(parseBill({ ...bill, paidNow: "", billDate: "2026-12-19" }, today)).toEqual({
      ok: false,
      errors: { billDate: "dateInFuture", paidNow: "choose" },
    });
  });

  it("checks the due date, GST and GSTIN", () => {
    const parsed = parseBill({ ...bill, dueDate: "2026-12-01", gstAmount: "5000", gstin: "27abcde1234f1z5x" }, today);
    expect(parsed).toEqual({ ok: false, errors: { gstin: "gstinInvalid", dueDate: "dueBeforeBill", gstAmount: "gstTooBig" } });
    const good = parseBill({ ...bill, gstAmount: "120", gstin: " 27abcde1234f1z5 " }, today);
    expect(good).toMatchObject({ ok: true, value: { gstAmount: 120, gstin: "27ABCDE1234F1Z5" } });
  });
});

describe("parseBillPayment", () => {
  const payment = { paidOn: today, account: "acc-1", method: "bank", reference: "UTR123", amount: "1,000" };

  it("accepts a part payment and refuses more than is left", () => {
    expect(parseBillPayment(payment, today, 2400)).toMatchObject({ ok: true, value: { amount: 1000 } });
    expect(parseBillPayment(payment, today, 500)).toEqual({ ok: false, errors: { amount: "moreThanLeft" } });
  });
});

describe("parseSubmission", () => {
  it("needs a note; the amount is optional", () => {
    expect(parseSubmission({ note: "", amount: "" })).toEqual({ ok: false, errors: { note: "required" } });
    expect(parseSubmission({ note: "Vegetables", amount: "" })).toEqual({ ok: true, value: { note: "Vegetables", amount: null } });
    expect(parseSubmission({ note: "Vegetables", amount: "0" })).toEqual({ ok: false, errors: { amount: "moneyInvalid" } });
  });
});

describe("billProgress", () => {
  it("counts paid and waiting payments, leaving out rejected and cancelled ones", () => {
    expect(billProgress(5000, [])).toEqual({ paid: 0, waiting: 0, left: 5000, state: "unpaid" });
    expect(
      billProgress(5000, [
        { amount: 1000, status: "paid" },
        { amount: 2000, status: "waiting_approval" },
        { amount: 500, status: "rejected" },
        { amount: 700, status: "cancelled" },
      ]),
    ).toEqual({ paid: 1000, waiting: 2000, left: 2000, state: "partPaid" });
    expect(billProgress(1000, [{ amount: 1000, status: "paid" }])).toEqual({ paid: 1000, waiting: 0, left: 0, state: "paid" });
  });
});

describe("looksLikeSameBill", () => {
  const existing = { vendor: "Kagal  kirana stores", bill_number: "inv-101", amount: 2400 };
  it("matches vendor, number and amount, ignoring case and spaces", () => {
    expect(looksLikeSameBill({ vendor: "Kagal Kirana Stores", billNumber: "INV-101", amount: 2400 }, existing)).toBe(true);
    expect(looksLikeSameBill({ vendor: "Kagal Kirana Stores", billNumber: "INV-102", amount: 2400 }, existing)).toBe(false);
    expect(looksLikeSameBill({ vendor: "Kagal Kirana Stores", billNumber: null, amount: 2400 }, existing)).toBe(false);
  });
});
