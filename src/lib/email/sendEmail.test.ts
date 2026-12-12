import { afterEach, describe, expect, it, vi } from "vitest";
import { sendToInbox } from "./sendEmail";

const message = { subject: "New stay enquiry from Asha", text: "Details" };
const settings = {
  RESEND_API_KEY: "test-key",
  ENQUIRY_INBOX: "inbox@example.org",
  EMAIL_FROM: "Website <website@example.org>",
};

const answer = (status: number, body: unknown) =>
  vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => vi.restoreAllMocks());

describe("sendToInbox", () => {
  it("sends the message to the shared inbox through Resend", async () => {
    const send = answer(200, { id: "abc" });
    const result = await sendToInbox(message, settings, send);

    expect(result).toEqual({ ok: true, id: "abc" });
    const [url, init] = send.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer test-key" });
    expect(JSON.parse(String(init?.body))).toEqual({
      from: "Website <website@example.org>",
      to: ["inbox@example.org"],
      subject: "New stay enquiry from Asha",
      text: "Details",
    });
  });

  it("can be pointed at a stand-in service for browser tests", async () => {
    const send = answer(200, { id: "abc" });
    await sendToInbox(message, { ...settings, RESEND_API_URL: "http://localhost:3199/emails" }, send);
    expect(send.mock.calls[0][0]).toBe("http://localhost:3199/emails");
  });

  it.each(["RESEND_API_KEY", "ENQUIRY_INBOX", "EMAIL_FROM"])(
    "does not try to send when %s is missing",
    async (missing) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const send = answer(200, { id: "abc" });
      const result = await sendToInbox(message, { ...settings, [missing]: "" }, send);
      expect(result).toEqual({ ok: false, reason: "notConfigured" });
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("reports a refusal from Resend without logging the enquiry", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await sendToInbox(message, settings, answer(403, { message: "no" }));
    expect(result).toEqual({ ok: false, reason: "rejected" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("Asha");
  });

  it("reports when Resend cannot be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const send = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("network down"));
    expect(await sendToInbox(message, settings, send)).toEqual({
      ok: false,
      reason: "unreachable",
    });
  });
});
