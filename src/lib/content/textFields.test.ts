import { describe, expect, it } from "vitest";
import { parseTextGroup, tidyPhone } from "./textFields";

describe("tidyPhone", () => {
  it("adds India's code, spacing mobile numbers the usual way", () => {
    expect(tidyPhone("9876543210")).toBe("+91 98765 43210");
    expect(tidyPhone("+91-98765-43210")).toBe("+91 98765 43210");
    expect(tidyPhone("0231 2345678")).toBe("+91 2312345678");
  });

  it("keeps overseas numbers as typed digits", () => {
    expect(tidyPhone("+44 20 7946 0958")).toBe("+442079460958");
  });
});

describe("parseTextGroup", () => {
  const contact = {
    phone_main: " 98765 43210 ",
    phone_other: "",
    whatsapp: "98765 43210",
    email: "info@snehabandh.org",
    visiting_hours: "Every day,\n 10 am to 6 pm ",
    directions_road: "From Kolhapur, take the Kagal road.\r\nTurn left after the toll plaza.",
    directions_rail: "",
  };

  it("tidies contact details and keeps blanks as 'not given yet'", () => {
    expect(parseTextGroup("contact", contact)).toEqual({
      ok: true,
      value: {
        phone_main: "+91 98765 43210",
        phone_other: "",
        whatsapp: "+91 98765 43210",
        email: "info@snehabandh.org",
        visiting_hours: "Every day, 10 am to 6 pm",
        directions_road: "From Kolhapur, take the Kagal road.\nTurn left after the toll plaza.",
        directions_rail: "",
      },
    });
  });

  it("explains a wrong phone number, email or text that is too long", () => {
    expect(
      parseTextGroup("contact", { ...contact, phone_main: "12345", email: "info at snehabandh", directions_rail: "x".repeat(1001) }),
    ).toEqual({ ok: false, errors: { phone_main: "phoneInvalid", email: "emailInvalid", directions_rail: "tooLong" } });
  });

  it("checks only the fields of the chosen group", () => {
    const parsed = parseTextGroup("pages", { home_intro: "Welcome.", about_story: "", about_mission: "", email: "bad" });
    expect(parsed).toEqual({ ok: true, value: { home_intro: "Welcome.", about_story: "", about_mission: "" } });
  });
});
