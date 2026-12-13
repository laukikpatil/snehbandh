import { afterEach, describe, expect, it, vi } from "vitest";
import { insertRow, markAlertSent } from "./rows";

const row = { facility_id: "kagal", name: "Asha Kulkarni", phone: "+91 98765 43210" };
const settings = {
  SUPABASE_URL: "https://example.supabase.co/",
  SUPABASE_SECRET_KEY: "sb_secret_test",
};
const ID = "0b7c6a3e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";

// A 204 ("done, nothing to return") answer cannot carry a body.
const answer = (status: number, body: unknown) =>
  vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(status === 204 ? null : JSON.stringify(body), { status }));
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

afterEach(() => vi.restoreAllMocks());

describe("insertRow", () => {
  it("adds the row to the named table with the secret key and returns its id", async () => {
    const send = answer(201, [{ id: ID }]);
    expect(await insertRow("visit_requests", row, settings, send)).toEqual({ ok: true, id: ID });

    const [url, init] = send.mock.calls[0];
    expect(url).toBe("https://example.supabase.co/rest/v1/visit_requests?select=id");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ apikey: "sb_secret_test" });
    expect(JSON.parse(String(init?.body))).toEqual(row);
  });

  it("does not try to save when the database settings are missing", async () => {
    quiet();
    const send = answer(201, [{ id: ID }]);
    expect(
      await insertRow("enquiries", row, { SUPABASE_URL: settings.SUPABASE_URL }, send),
    ).toEqual({ ok: false, reason: "notConfigured" });
    expect(send).not.toHaveBeenCalled();
  });

  it("reports a refusal without logging the visitor's details", async () => {
    const log = quiet();
    expect(await insertRow("enquiries", row, settings, answer(400, { message: "bad" }))).toEqual({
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
    expect(await insertRow("enquiries", row, settings, send)).toEqual({
      ok: false,
      reason: "unreachable",
    });
  });
});

describe("markAlertSent", () => {
  it("marks the saved row as emailed", async () => {
    const send = answer(204, null);
    expect(await markAlertSent("enquiries", ID, settings, send)).toBe(true);
    const [url, init] = send.mock.calls[0];
    expect(url).toBe(`https://example.supabase.co/rest/v1/enquiries?id=eq.${ID}`);
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual({ alert_sent: true });
  });

  it("refuses anything that is not a row id", async () => {
    const send = answer(204, null);
    expect(await markAlertSent("enquiries", "1;drop", settings, send)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
});
