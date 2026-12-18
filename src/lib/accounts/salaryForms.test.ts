import { describe, expect, it } from "vitest";
import { advanceLeft, parseAdvance, parseEmployee, parseSalary, salaryNet } from "./salaryForms";

const today = "2026-12-18";
const salary = { month: "2026-12", paidOn: "2026-12-10", account: "acc-1", method: "bank", pf: "1,800" };

describe("parseEmployee", () => {
  it("accepts an employee and reads the ticked deductions", () => {
    const parsed = parseEmployee({
      name: "Sunita Pawar",
      jobTitle: "Cook",
      joinedOn: "2025-04-01",
      monthlySalary: "₹15,000",
      pf: "yes",
    });
    expect(parsed).toEqual({
      ok: true,
      value: { name: "Sunita Pawar", jobTitle: "Cook", joinedOn: "2025-04-01", monthlySalary: 15000, pf: true, esi: false, professionalTax: false },
    });
  });

  it("needs a name, job, joining day and salary", () => {
    expect(parseEmployee({ name: "", jobTitle: "", joinedOn: "", monthlySalary: "0" })).toEqual({
      ok: false,
      errors: { name: "required", jobTitle: "required", joinedOn: "required", monthlySalary: "moneyInvalid" },
    });
  });
});

describe("parseSalary", () => {
  it("treats blank amounts as nothing", () => {
    const parsed = parseSalary(salary, today, 15000, 0);
    expect(parsed).toMatchObject({ ok: true, value: { pf: 1800, overtime: 0, tds: 0, note: null, reference: null } });
    if (parsed.ok) expect(salaryNet(15000, parsed.value)).toBe(13200);
  });

  it("refuses a month still to come or written wrongly", () => {
    expect(parseSalary({ ...salary, month: "2027-01" }, today, 15000, 0)).toMatchObject({ ok: false, errors: { month: "monthInvalid" } });
    expect(parseSalary({ ...salary, month: "2026-13" }, today, 15000, 0)).toMatchObject({ ok: false, errors: { month: "monthInvalid" } });
  });

  it("refuses more leave than the pay, more recovery than the advance, or deductions above the pay", () => {
    expect(parseSalary({ ...salary, leaveDeduction: "16000" }, today, 15000, 0)).toMatchObject({
      ok: false,
      errors: { leaveDeduction: "leaveTooMuch" },
    });
    expect(parseSalary({ ...salary, advanceRecovery: "500" }, today, 15000, 400)).toMatchObject({
      ok: false,
      errors: { advanceRecovery: "recoveryTooMuch" },
    });
    expect(parseSalary({ ...salary, tds: "14000" }, today, 15000, 0)).toMatchObject({
      ok: false,
      errors: { otherDeduction: "deductionsTooMuch" },
    });
  });

  it("needs the day, account and how it was paid", () => {
    expect(parseSalary({ month: "2026-12" }, today, 15000, 0)).toMatchObject({
      ok: false,
      errors: { paidOn: "required", account: "choose", method: "choose" },
    });
  });
});

describe("advances", () => {
  it("checks an advance", () => {
    expect(parseAdvance({ givenOn: today, account: "a", amount: "2,000", method: "cash", note: "Festival" }, today)).toMatchObject({
      ok: true,
      value: { amount: 2000 },
    });
    expect(parseAdvance({ givenOn: "2099-01-01", account: "", amount: "", method: "", note: "" }, today)).toMatchObject({
      ok: false,
      errors: { givenOn: "dateInFuture", account: "choose", amount: "required", method: "choose", note: "required" },
    });
  });

  it("counts what is left to recover: paid advances less paid or waiting recoveries", () => {
    expect(
      advanceLeft(
        [
          { amount: 3000, status: "paid" },
          { amount: 5000, status: "waiting_approval" },
          { amount: 1000, status: "cancelled" },
        ],
        [
          { advance_recovery: 1000, status: "paid" },
          { advance_recovery: 500, status: "waiting_approval" },
          { advance_recovery: 700, status: "rejected" },
        ],
      ),
    ).toBe(1500);
  });
});
