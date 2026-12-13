import { describe, expect, it } from "vitest";
import { parseEnquiry } from "./enquiry";

const valid = {
  name: "Asha Kulkarni",
  phone: "+91 98765 43210",
  stayFor: "relative",
  stayLength: "short",
  preferredDates: "From 10 January, for two weeks",
  roomType: "room1",
  message: "My mother uses a walking stick.",
  consent: true,
};

describe("parseEnquiry", () => {
  it("accepts a complete enquiry", () => {
    const result = parseEnquiry(valid);
    expect(result).toEqual({ ok: true, enquiry: valid });
  });

  it("accepts the shortest possible enquiry and fills in sensible blanks", () => {
    const result = parseEnquiry({
      name: "Ravi",
      phone: "9876543210",
      stayFor: "self",
      stayLength: "long",
      preferredDates: "   ",
      roomType: "",
      message: "",
      consent: true,
    });
    expect(result).toEqual({
      ok: true,
      enquiry: {
        name: "Ravi",
        phone: "9876543210",
        stayFor: "self",
        stayLength: "long",
        preferredDates: undefined,
        roomType: "notSure",
        message: undefined,
        consent: true,
      },
    });
  });

  it("removes stray spaces around what the visitor typed", () => {
    const result = parseEnquiry({ ...valid, name: "  Asha Kulkarni  " });
    expect(result.ok && result.enquiry.name).toBe("Asha Kulkarni");
  });

  it("reports every missing required field at once", () => {
    const result = parseEnquiry({});
    expect(result).toEqual({
      ok: false,
      errors: {
        name: "required",
        phone: "required",
        stayFor: "choose",
        stayLength: "choose",
        consent: "consent",
      },
    });
  });

  it("treats a name of only spaces as missing", () => {
    expect(parseEnquiry({ ...valid, name: "   " })).toEqual({
      ok: false,
      errors: { name: "required" },
    });
  });

  it("rejects names that are too short or too long", () => {
    expect(parseEnquiry({ ...valid, name: "A" })).toEqual({
      ok: false,
      errors: { name: "tooShort" },
    });
    expect(parseEnquiry({ ...valid, name: "A".repeat(101) })).toEqual({
      ok: false,
      errors: { name: "tooLong" },
    });
  });

  it.each([
    "+91 98765 43210",
    "098765 43210",
    "(0231) 254-5678",
    "+44 20 7946 0958",
    "+1 (415) 555-0132",
  ])("accepts the phone number %s", (phone) => {
    expect(parseEnquiry({ ...valid, phone }).ok).toBe(true);
  });

  it.each(["12345", "98765 4321a", "+91 98765 43210 12345", "call me"])(
    "rejects the phone number %s",
    (phone) => {
      expect(parseEnquiry({ ...valid, phone })).toEqual({
        ok: false,
        errors: { phone: "phoneInvalid" },
      });
    },
  );

  it("only accepts the offered choices", () => {
    expect(
      parseEnquiry({ ...valid, stayFor: "neighbour", stayLength: "forever", roomType: "suite" }),
    ).toEqual({
      ok: false,
      errors: { stayFor: "choose", stayLength: "choose", roomType: "choose" },
    });
  });

  it("requires the visitor to agree to be contacted", () => {
    expect(parseEnquiry({ ...valid, consent: false })).toEqual({
      ok: false,
      errors: { consent: "consent" },
    });
    expect(parseEnquiry({ ...valid, consent: "on" })).toEqual({
      ok: false,
      errors: { consent: "consent" },
    });
  });

  it("limits the length of free text", () => {
    expect(parseEnquiry({ ...valid, message: "x".repeat(1001) })).toEqual({
      ok: false,
      errors: { message: "tooLong" },
    });
    expect(parseEnquiry({ ...valid, preferredDates: "x".repeat(201) })).toEqual({
      ok: false,
      errors: { preferredDates: "tooLong" },
    });
  });
});
