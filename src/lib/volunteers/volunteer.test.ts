import { describe, expect, it } from "vitest";
import { parseVolunteer } from "./volunteer";

const form = {
  name: " Asha Kulkarni ",
  phone: "98765 43210",
  email: "",
  helpWith: "driving,teaching",
  availability: "Saturday mornings",
  message: "",
  consent: true,
};

describe("parseVolunteer", () => {
  it("accepts a sign-up, keeping the ways to help in a fixed order and dropping blanks", () => {
    expect(parseVolunteer(form)).toEqual({
      ok: true,
      volunteer: {
        name: "Asha Kulkarni",
        phone: "98765 43210",
        email: undefined,
        helpWith: ["teaching", "driving"],
        availability: "Saturday mornings",
        message: undefined,
        consent: true,
      },
    });
  });

  it("explains what is missing or wrong", () => {
    expect(
      parseVolunteer({ ...form, name: "", phone: "123", email: "asha at home", helpWith: "", availability: "", consent: false }),
    ).toEqual({
      ok: false,
      errors: {
        name: "required",
        phone: "phoneInvalid",
        email: "emailInvalid",
        helpWith: "chooseSome",
        availability: "required",
        consent: "consentVolunteer",
      },
    });
  });

  it("refuses a way to help that is not on the list", () => {
    expect(parseVolunteer({ ...form, helpWith: "teaching,gardening" })).toEqual({ ok: false, errors: { helpWith: "chooseSome" } });
  });

  it("keeps an email address and a message", () => {
    const result = parseVolunteer({ ...form, email: "asha@example.org", message: "I am a retired teacher." });
    expect(result.ok && [result.volunteer.email, result.volunteer.message]).toEqual(["asha@example.org", "I am a retired teacher."]);
  });
});
