import { describe, expect, it } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import type { Enquiry } from "@/lib/enquiry";
import { buildEnquiryEmail } from "./enquiryEmail";

const enquiry: Enquiry = {
  name: "Asha Kulkarni",
  phone: "+91 98765 43210",
  stayFor: "relative",
  stayLength: "short",
  preferredDates: "From 10 January, for two weeks",
  roomType: "room1",
  message: "My mother uses a walking stick.",
  consent: true,
};

describe("buildEnquiryEmail", () => {
  it("puts the visitor's name in the subject", () => {
    expect(buildEnquiryEmail(enquiry, en).subject).toBe(
      "New stay enquiry from Asha Kulkarni",
    );
  });

  it("lists every detail in plain words staff can read at a glance", () => {
    expect(buildEnquiryEmail(enquiry, en).text).toBe(
      [
        "A new stay enquiry has come in through the website.",
        "",
        "Name: Asha Kulkarni",
        "Phone: +91 98765 43210",
        "Stay is for: A parent or relative",
        "Length of stay: Short stay",
        "Preferred dates: From 10 January, for two weeks",
        "Room type: Room type 1 – name to be added",
        "",
        "Message:",
        "My mother uses a walking stick.",
        "",
        "The visitor agreed to be contacted about this enquiry.",
      ].join("\n"),
    );
  });

  it("says 'Not given' and 'Not sure yet' for details the visitor left out", () => {
    const { text } = buildEnquiryEmail(
      { ...enquiry, preferredDates: undefined, message: undefined, roomType: "notSure" },
      en,
    );
    expect(text).toContain("Preferred dates: Not given");
    expect(text).toContain("Room type: Not sure yet");
    expect(text).toContain("Message:\nNot given");
  });

  it("keeps the subject on one line even if the name contains line breaks", () => {
    const { subject } = buildEnquiryEmail({ ...enquiry, name: "Asha\r\nBcc: x" }, en);
    expect(subject).toBe("New stay enquiry from Asha Bcc: x");
  });
});
