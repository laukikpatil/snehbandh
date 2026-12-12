import { describe, expect, it, vi } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import { submitEnquiry, type SubmitSteps } from "./submitEnquiry";

const form = {
  name: "Asha Kulkarni",
  phone: "+91 98765 43210",
  stayFor: "relative",
  stayLength: "short",
  consent: true,
};
const NOW = new Date("2026-12-12T10:00:00Z");

function steps(saveOk: boolean, emailOk: boolean) {
  return {
    saveEnquiry: vi.fn<SubmitSteps["saveEnquiry"]>().mockResolvedValue(
      saveOk ? { ok: true, id: "id-1" } : { ok: false, reason: "unreachable" },
    ),
    sendToInbox: vi.fn<SubmitSteps["sendToInbox"]>().mockResolvedValue(
      emailOk ? { ok: true, id: "mail-1" } : { ok: false, reason: "rejected" },
    ),
    markAlertSent: vi.fn<SubmitSteps["markAlertSent"]>().mockResolvedValue(true),
    now: () => NOW,
  };
}

describe("submitEnquiry", () => {
  it("saves the enquiry, emails the inbox and records that the email went", async () => {
    const s = steps(true, true);
    expect(await submitEnquiry(form, en, s)).toEqual({ status: "sent" });
    expect(s.saveEnquiry).toHaveBeenCalledWith({
      enquiry: expect.objectContaining({ name: "Asha Kulkarni", roomType: "notSure" }),
      facilityId: "kagal",
      consentAt: NOW,
      consentText: en.enquiry.consent,
    });
    expect(s.sendToInbox).toHaveBeenCalledWith(
      expect.objectContaining({ subject: "New stay enquiry from Asha Kulkarni" }),
    );
    expect(s.markAlertSent).toHaveBeenCalledWith("id-1");
  });

  it("does nothing with an invalid enquiry and says what to fix", async () => {
    const s = steps(true, true);
    expect(await submitEnquiry({ ...form, phone: "123" }, en, s)).toEqual({
      status: "invalid",
      errors: { phone: "phoneInvalid" },
    });
    expect(s.saveEnquiry).not.toHaveBeenCalled();
    expect(s.sendToInbox).not.toHaveBeenCalled();
  });

  it("still counts as sent when the email fails but the enquiry was saved", async () => {
    const s = steps(true, false);
    expect(await submitEnquiry(form, en, s)).toEqual({ status: "sent" });
    expect(s.markAlertSent).not.toHaveBeenCalled();
  });

  it("still counts as sent when saving fails but the email reached the inbox", async () => {
    const s = steps(false, true);
    expect(await submitEnquiry(form, en, s)).toEqual({ status: "sent" });
    expect(s.markAlertSent).not.toHaveBeenCalled();
  });

  it("reports failure only when the enquiry reached the NGO by neither route", async () => {
    expect(await submitEnquiry(form, en, steps(false, false))).toEqual({ status: "failed" });
  });
});
