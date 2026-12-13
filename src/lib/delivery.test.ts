import { describe, expect, it, vi } from "vitest";
import { deliver, type DeliverySteps } from "./delivery";

const delivery = {
  table: "enquiries" as const,
  row: { name: "Asha" },
  email: { subject: "New stay enquiry from Asha", text: "Details" },
};

function steps(saveOk: boolean, emailOk: boolean) {
  return {
    insertRow: vi.fn<DeliverySteps["insertRow"]>().mockResolvedValue(
      saveOk ? { ok: true, id: "id-1" } : { ok: false, reason: "unreachable" },
    ),
    sendToInbox: vi.fn<DeliverySteps["sendToInbox"]>().mockResolvedValue(
      emailOk ? { ok: true, id: "mail-1" } : { ok: false, reason: "rejected" },
    ),
    markAlertSent: vi.fn<DeliverySteps["markAlertSent"]>().mockResolvedValue(true),
  };
}

describe("deliver", () => {
  it("saves, emails, and records that the email went", async () => {
    const s = steps(true, true);
    expect(await deliver(delivery, s)).toBe(true);
    expect(s.insertRow).toHaveBeenCalledWith("enquiries", { name: "Asha" });
    expect(s.sendToInbox).toHaveBeenCalledWith(delivery.email);
    expect(s.markAlertSent).toHaveBeenCalledWith("enquiries", "id-1");
  });

  it("counts as delivered when the email fails but the row was saved", async () => {
    const s = steps(true, false);
    expect(await deliver(delivery, s)).toBe(true);
    expect(s.markAlertSent).not.toHaveBeenCalled();
  });

  it("counts as delivered when saving fails but the email reached the inbox", async () => {
    const s = steps(false, true);
    expect(await deliver(delivery, s)).toBe(true);
    expect(s.markAlertSent).not.toHaveBeenCalled();
  });

  it("fails only when neither route reached the NGO", async () => {
    expect(await deliver(delivery, steps(false, false))).toBe(false);
  });
});
