import { describe, expect, it } from "vitest";
import { canManageStaff } from "./roles";
import { parseNewStaff } from "./staffForm";

describe("adding a staff member", () => {
  it("accepts a name, a Google email and a role, and tidies the email", () => {
    expect(parseNewStaff({ name: " Asha Patil ", email: " Asha.Patil@Gmail.com ", role: "staff" })).toEqual({
      ok: true,
      staff: { name: "Asha Patil", email: "asha.patil@gmail.com", role: "staff" },
    });
  });

  it("says what is missing", () => {
    expect(parseNewStaff({ name: "", email: "", role: "" })).toEqual({
      ok: false,
      errors: { name: "required", email: "required", role: "required" },
    });
  });

  it("rejects an email that is not an email, and unknown roles", () => {
    expect(parseNewStaff({ name: "Asha", email: "asha.gmail.com", role: "owner" })).toEqual({
      ok: false,
      errors: { email: "emailInvalid", role: "required" },
    });
  });

  it("rejects one-letter names", () => {
    expect(parseNewStaff({ name: "A", email: "a@gmail.com", role: "staff" })).toMatchObject({
      ok: false,
      errors: { name: "nameTooShort" },
    });
  });
});

describe("who manages staff", () => {
  it("only super admins", () => {
    expect(canManageStaff("super_admin")).toBe(true);
    expect(canManageStaff("staff")).toBe(false);
  });
});
