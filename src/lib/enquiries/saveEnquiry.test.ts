import { afterEach, describe, expect, it, vi } from "vitest";
import type { Enquiry } from "@/lib/enquiry";
import { markAlertSent, saveEnquiry } from "./saveEnquiry";

const enquiry: Enquiry = {
  name: "Asha Kulkarni",
  phone: "+91 98765 43210",
  stayFor: "relative",
  stayLength: "short",
  preferredDates: undefined,
  roomType: "notSure",
  message: "Walking stick",
  consent: true,
};
const input = {
  enquiry,
  facilityId: "kagal",
  consentAt: new Date("2026-12-12T10:00:00Z"),
  consentText: "I agree to be contacted.",
};
const settings = { SUPABASE_URL: "https://example.supabase.co/", SUPABASE_SECRET_KEY: "sb_secret_test" };
const ID = "0b7c6a3e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";

// A 204 ("done, nothing to return") answer cannot carry a body.
const answer = (status: number, body: unknown) =>
  vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(status === 204 ? null : JSON.stringify(body), { status }));
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

afterEach(() => vi.restoreAllMocks());

describe("saveEnquiry", () => {
  it("saves the enquiry with its facility and consent, and returns its id", async () => {
    const send = answer(201, [{ id: ID }]);
    expect(await saveEnquiry(input, settings, send)).toEqual({ ok: true, id: ID });

    const [url, init] = send.mock.calls[0];
    expect(url).toBe("https://example.supabase.co/rest/v1/enquiries?select=id");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ apikey: "sb_secret_test" });
    expect(JSON.parse(String(init?.body))).toEqual({
      facility_id: "kagal",
      name: "Asha Kulkarni",
      phone: "+91 98765 43210",
      stay_for: "relative",
      stay_length: "short",
      preferred_dates: null,
      room_type: "notSure",
      message: "Walking stick",
      consent_at: "2026-12-12T10:00:00.000Z",
      consent_text: "I agree to be contacted.",
    });
  });

  it("does not try to save when the database settings are missing", async () => {
    quiet();
    const send = answer(201, [{ id: ID }]);
    expect(await saveEnquiry(input, { SUPABASE_URL: settings.SUPABASE_URL }, send)).toEqual({
      ok: false,
      reason: "notConfigured",
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("reports a refusal without logging the visitor's details", async () => {
    const log = quiet();
    expect(await saveEnquiry(input, settings, answer(400, { message: "bad" }))).toEqual({
      ok: false,
      reason: "rejected",
    });
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain("Asha");
    expect(logged).not.toContain("98765");
  });

  it("reports when the database cannot be reached", async () => {
    quiet();
    const send = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("down"));
    expect(await saveEnquiry(input, settings, send)).toEqual({ ok: false, reason: "unreachable" });
  });
});

describe("markAlertSent", () => {
  it("marks the saved enquiry as emailed", async () => {
    const send = answer(204, null);
    expect(await markAlertSent(ID, settings, send)).toBe(true);
    const [url, init] = send.mock.calls[0];
    expect(url).toBe(`https://example.supabase.co/rest/v1/enquiries?id=eq.${ID}`);
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual({ alert_sent: true });
  });

  it("refuses anything that is not an enquiry id", async () => {
    const send = answer(204, null);
    expect(await markAlertSent("1;drop", settings, send)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
});
