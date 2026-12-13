import { describe, expect, it } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import type { Enquiry } from "@/lib/enquiry";
import { enquiryWhatsAppText, visitWhatsAppText } from "./whatsappText";

const enquiry: Enquiry = {
  name: "Asha Kulkarni",
  phone: "+91 98765 43210",
  stayFor: "relative",
  stayLength: "long",
  preferredDates: "From February",
  roomType: "notSure",
  message: "Private note",
  consent: true,
};

describe("enquiryWhatsAppText", () => {
  it("sums up the enquiry without the private message", () => {
    expect(enquiryWhatsAppText(enquiry, en)).toBe(
      [
        "Hello Snehabandh, I have just sent a stay enquiry through your website.",
        "Name: Asha Kulkarni",
        "Stay is for: A parent or relative",
        "Length of stay: Long stay",
        "Preferred dates: From February",
      ].join("\n"),
    );
  });

  it("leaves out dates the visitor did not give", () => {
    expect(enquiryWhatsAppText({ ...enquiry, preferredDates: undefined }, en)).not.toContain(
      "Preferred dates",
    );
  });
});

describe("visitWhatsAppText", () => {
  it("sums up the visit request", () => {
    expect(
      visitWhatsAppText(
        {
          name: "Asha Kulkarni",
          phone: "+91 98765 43210",
          visitDate: "2026-12-20",
          timeOfDay: "morning",
          visitors: 2,
          consent: true,
        },
        en,
      ),
    ).toBe(
      [
        "Hello Snehabandh, I have just asked to visit through your website.",
        "Name: Asha Kulkarni",
        "Preferred date: Sunday, 20 December 2026",
        "Time of day: Morning",
        "Number of visitors: 2",
      ].join("\n"),
    );
  });
});
