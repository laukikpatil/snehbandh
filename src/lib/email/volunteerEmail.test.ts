import { describe, expect, it } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import { buildVolunteerEmail } from "./volunteerEmail";

const volunteer = {
  name: "Asha\nKulkarni",
  phone: "+91 98765 43210",
  email: undefined,
  helpWith: ["teaching" as const, "driving" as const],
  availability: "Saturday mornings",
  message: "I am a retired teacher.",
  consent: true as const,
};

describe("buildVolunteerEmail", () => {
  it("names the person on one line in the subject and lists what they offered", () => {
    expect(buildVolunteerEmail(volunteer, en)).toEqual({
      subject: "New volunteer sign-up from Asha Kulkarni",
      text: [
        "Someone has offered to volunteer through the website.",
        "",
        "Name: Asha\nKulkarni",
        "Phone: +91 98765 43210",
        "Email: Not given",
        "Would like to help with: Teaching, talks or hobbies, Driving",
        "Free: Saturday mornings",
        "Message: I am a retired teacher.",
        "",
        "They agreed to be contacted about volunteering.",
      ].join("\n"),
    });
  });
});
