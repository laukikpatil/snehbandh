import { describe, expect, it, vi } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import { submitVisit, type SubmitVisitSteps } from "./submitVisit";

const form = {
  name: "Asha Kulkarni",
  phone: "+91 98765 43210",
  visitDate: "2026-12-20",
  timeOfDay: "morning",
  visitors: "2",
  consent: true,
};
const NOW = new Date("2026-12-12T10:00:00Z");
const steps = (delivered: boolean) => ({
  deliver: vi.fn<SubmitVisitSteps["deliver"]>().mockResolvedValue(delivered),
  now: () => NOW,
});

describe("submitVisit", () => {
  it("saves the request with its consent record, emails it, and offers WhatsApp text", async () => {
    const s = steps(true);
    const result = await submitVisit(form, en, s);
    expect(result).toEqual({ status: "sent", whatsappText: expect.stringContaining("Morning") });
    expect(s.deliver).toHaveBeenCalledWith({
      table: "visit_requests",
      row: {
        facility_id: "kagal",
        name: "Asha Kulkarni",
        phone: "+91 98765 43210",
        visit_date: "2026-12-20",
        time_of_day: "morning",
        visitors: 2,
        consent_at: "2026-12-12T10:00:00.000Z",
        consent_text: en.visit.consent,
      },
      email: expect.objectContaining({ subject: "New visit request from Asha Kulkarni" }),
    });
  });

  it("does nothing with a date in the past and says what to fix", async () => {
    const s = steps(true);
    expect(await submitVisit({ ...form, visitDate: "2026-12-01" }, en, s)).toEqual({
      status: "invalid",
      errors: { visitDate: "datePast" },
    });
    expect(s.deliver).not.toHaveBeenCalled();
  });

  it("reports failure when the request reached the NGO by neither route", async () => {
    expect(await submitVisit(form, en, steps(false))).toEqual({ status: "failed" });
  });
});
