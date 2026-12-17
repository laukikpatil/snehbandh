import { describe, expect, it, vi } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import { submitVolunteer, type SubmitVolunteerSteps } from "./submitVolunteer";

const form = {
  name: "Asha Kulkarni",
  phone: "+91 98765 43210",
  email: "",
  helpWith: "teaching,events",
  availability: "Saturday mornings",
  message: "",
  consent: true,
};
const NOW = new Date("2026-12-17T10:00:00Z");
const steps = (delivered: boolean) => ({
  deliver: vi.fn<SubmitVolunteerSteps["deliver"]>().mockResolvedValue(delivered),
  now: () => NOW,
});

describe("submitVolunteer", () => {
  it("saves the sign-up with its consent record, emails it, and offers WhatsApp text", async () => {
    const s = steps(true);
    const result = await submitVolunteer(form, en, s);
    expect(result).toEqual({ status: "sent", whatsappText: expect.stringContaining("Celebrations and events") });
    expect(s.deliver).toHaveBeenCalledWith({
      table: "volunteers",
      row: {
        facility_id: "kagal",
        name: "Asha Kulkarni",
        phone: "+91 98765 43210",
        email: null,
        help_with: ["teaching", "events"],
        availability: "Saturday mornings",
        message: null,
        consent_at: "2026-12-17T10:00:00.000Z",
        consent_text: en.volunteer.consent,
      },
      email: expect.objectContaining({ subject: "New volunteer sign-up from Asha Kulkarni" }),
    });
  });

  it("does nothing without a way to help and says what to fix", async () => {
    const s = steps(true);
    expect(await submitVolunteer({ ...form, helpWith: "" }, en, s)).toEqual({ status: "invalid", errors: { helpWith: "chooseSome" } });
    expect(s.deliver).not.toHaveBeenCalled();
  });

  it("says so when neither the database nor email could be reached", async () => {
    expect(await submitVolunteer(form, en, steps(false))).toEqual({ status: "failed" });
  });
});
