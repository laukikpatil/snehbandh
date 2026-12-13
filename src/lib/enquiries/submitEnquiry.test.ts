import { describe, expect, it, vi } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import { submitEnquiry, type SubmitEnquirySteps } from "./submitEnquiry";

const form = {
  name: "Asha Kulkarni",
  phone: "+91 98765 43210",
  stayFor: "relative",
  stayLength: "short",
  consent: true,
};
const NOW = new Date("2026-12-12T10:00:00Z");
const steps = (delivered: boolean) => ({
  deliver: vi.fn<SubmitEnquirySteps["deliver"]>().mockResolvedValue(delivered),
  now: () => NOW,
});

describe("submitEnquiry", () => {
  it("saves the enquiry for the Kagal facility with its consent record, and emails it", async () => {
    const s = steps(true);
    expect(await submitEnquiry(form, en, s)).toEqual({
      status: "sent",
      whatsappText: expect.stringContaining("Name: Asha Kulkarni"),
    });
    expect(s.deliver).toHaveBeenCalledWith({
      table: "enquiries",
      row: {
        facility_id: "kagal",
        name: "Asha Kulkarni",
        phone: "+91 98765 43210",
        stay_for: "relative",
        stay_length: "short",
        preferred_dates: null,
        room_type: "notSure",
        message: null,
        consent_at: "2026-12-12T10:00:00.000Z",
        consent_text: en.enquiry.consent,
      },
      email: expect.objectContaining({ subject: "New stay enquiry from Asha Kulkarni" }),
    });
  });

  it("does nothing with an invalid enquiry and says what to fix", async () => {
    const s = steps(true);
    expect(await submitEnquiry({ ...form, phone: "123" }, en, s)).toEqual({
      status: "invalid",
      errors: { phone: "phoneInvalid" },
    });
    expect(s.deliver).not.toHaveBeenCalled();
  });

  it("reports failure when the enquiry reached the NGO by neither route", async () => {
    expect(await submitEnquiry(form, en, steps(false))).toEqual({ status: "failed" });
  });
});
