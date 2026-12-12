import { describe, expect, it } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import { buildVisitEmail } from "./visitEmail";

const visit = {
  name: "Asha Kulkarni",
  phone: "+91 98765 43210",
  visitDate: "2026-12-20",
  timeOfDay: "afternoon" as const,
  visitors: 3,
  consent: true as const,
};

describe("buildVisitEmail", () => {
  it("names the visitor in the subject and lists the details", () => {
    expect(buildVisitEmail(visit, en)).toEqual({
      subject: "New visit request from Asha Kulkarni",
      text: [
        "A new request to visit has come in through the website.",
        "",
        "Name: Asha Kulkarni",
        "Phone: +91 98765 43210",
        "Preferred date: Sunday, 20 December 2026",
        "Time of day: Afternoon",
        "Number of visitors: 3",
        "",
        "The visitor agreed to be contacted about this visit.",
      ].join("\n"),
    });
  });

  it("keeps the subject on one line", () => {
    expect(buildVisitEmail({ ...visit, name: "Asha\nKulkarni" }, en).subject).toBe(
      "New visit request from Asha Kulkarni",
    );
  });
});
