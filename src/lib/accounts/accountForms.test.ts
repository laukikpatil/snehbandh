import { describe, expect, it } from "vitest";
import { parseCategory, parseIncome, parseMoneyAccount, parseReason, parseSettings, parseTransfer } from "./accountForms";

const today = "2026-12-18";

const income = {
  date: "2026-12-10",
  account: "a1",
  category: "c1",
  amount: "₹1,25,000",
  method: "bank",
  party: "Ravi Patil",
  description: "Donation for Diwali",
  reference: "",
};

describe("money in", () => {
  it("accepts a complete entry and reads rupees written the Indian way", () => {
    const parsed = parseIncome(income, today);
    expect(parsed).toEqual({
      ok: true,
      value: { ...income, amount: 125000, reference: null },
    });
  });

  it("explains each problem", () => {
    const parsed = parseIncome(
      { date: "2026-12-19", account: "", category: "", amount: "0", method: "", party: "R", description: "", reference: "" },
      today,
    );
    expect(parsed).toEqual({
      ok: false,
      errors: {
        date: "dateInFuture",
        account: "choose",
        category: "choose",
        amount: "moneyInvalid",
        method: "choose",
        party: "tooShort",
        description: "required",
      },
    });
  });

  it("refuses negative amounts and more than 10 crore", () => {
    expect(parseIncome({ ...income, amount: "-500" }, today)).toMatchObject({ ok: false, errors: { amount: "moneyInvalid" } });
    expect(parseIncome({ ...income, amount: "100000001" }, today)).toMatchObject({ ok: false, errors: { amount: "moneyInvalid" } });
  });
});

describe("moving money between accounts", () => {
  const transfer = { date: "2026-12-10", from: "a1", to: "a2", amount: "2000", description: "Cash deposited", reference: "" };

  it("accepts a move between two accounts", () => {
    expect(parseTransfer(transfer, today)).toMatchObject({ ok: true, value: { amount: 2000 } });
  });

  it("refuses moving money into the same account", () => {
    expect(parseTransfer({ ...transfer, to: "a1" }, today)).toEqual({ ok: false, errors: { to: "sameAccount" } });
  });
});

describe("cancelling an entry", () => {
  it("needs a reason of at least 3 letters", () => {
    expect(parseReason({ reason: "ab" })).toEqual({ ok: false, errors: { reason: "reasonTooShort" } });
    expect(parseReason({ reason: " Typed twice " })).toEqual({ ok: true, value: "Typed twice" });
  });
});

describe("settings", () => {
  const account = { name: "State Bank", kind: "bank", lastDigits: "4321", openingBalance: "-1,500", openingDate: "2026-12-01" };

  it("keeps only the last 4 digits, and only for bank accounts", () => {
    expect(parseMoneyAccount(account)).toMatchObject({ ok: true, value: { lastDigits: "4321", openingBalance: -1500 } });
    expect(parseMoneyAccount({ ...account, kind: "cash" })).toMatchObject({ ok: true, value: { lastDigits: null } });
    expect(parseMoneyAccount({ ...account, lastDigits: "12345678" })).toEqual({
      ok: false,
      errors: { lastDigits: "lastDigitsInvalid" },
    });
  });

  it("treats an empty opening balance as zero", () => {
    expect(parseMoneyAccount({ ...account, openingBalance: "" })).toMatchObject({ ok: true, value: { openingBalance: 0 } });
  });

  it("checks categories and the approval limit", () => {
    expect(parseCategory({ name: "Rent", direction: "out" })).toEqual({ ok: true, value: { name: "Rent", direction: "out" } });
    expect(parseCategory({ name: "", direction: "sideways" })).toEqual({
      ok: false,
      errors: { name: "required", direction: "choose" },
    });
    expect(parseSettings({ approvalLimit: "10,000", stayCashAccount: "a1", stayBankAccount: "a2" })).toMatchObject({
      ok: true,
      value: { approvalLimit: 10000 },
    });
    expect(parseSettings({ approvalLimit: "lots", stayCashAccount: "", stayBankAccount: "a2" })).toEqual({
      ok: false,
      errors: { approvalLimit: "limitInvalid", stayCashAccount: "choose" },
    });
  });
});
