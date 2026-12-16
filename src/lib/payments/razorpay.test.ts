import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  cancelRazorpayLink,
  createRazorpayLink,
  razorpayEnabled,
  readRazorpayMessage,
  signatureIsValid,
} from "./razorpay";

const settings = {
  RAZORPAY_KEY_ID: "rzp_test_abc",
  RAZORPAY_KEY_SECRET: "secret",
  RAZORPAY_WEBHOOK_SECRET: "hook-secret",
  RAZORPAY_API_URL: "http://razorpay.test",
};
const ours = "0b7c4a2e-1d3f-4e5a-9b8c-7d6e5f4a3b2c";

const sign = (body: string, secret = "hook-secret") => createHmac("sha256", secret).update(body).digest("hex");

describe("razorpayEnabled", () => {
  it("is off until all three settings are present", () => {
    expect(razorpayEnabled(settings)).toBe(true);
    expect(razorpayEnabled({ ...settings, RAZORPAY_WEBHOOK_SECRET: undefined })).toBe(false);
    expect(razorpayEnabled({})).toBe(false);
  });
});

describe("createRazorpayLink", () => {
  it("asks for the amount in paise, with no SMS or email from Razorpay", async () => {
    const send = vi.fn(async () =>
      Response.json({ id: "plink_Abc123XYZ", short_url: "https://rzp.io/i/abc", status: "created" }),
    );
    const result = await createRazorpayLink(
      { referenceId: ours, amount: 12500, description: "Stay", customer: { name: "Kamala", contact: "98765 43210" } },
      settings,
      send,
    );
    expect(result).toEqual({ ok: true, razorpayId: "plink_Abc123XYZ", shortUrl: "https://rzp.io/i/abc" });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://razorpay.test/v1/payment_links");
    expect(init.headers).toMatchObject({ Authorization: `Basic ${Buffer.from("rzp_test_abc:secret").toString("base64")}` });
    expect(JSON.parse(String(init.body))).toMatchObject({
      amount: 1_250_000,
      currency: "INR",
      reference_id: ours,
      customer: { name: "Kamala", contact: "+919876543210" },
      notify: { sms: false, email: false },
    });
  });

  it("reports a refusal or an unreachable Razorpay as a failure", async () => {
    const link = { referenceId: ours, amount: 1, description: "x", customer: { name: "K", contact: null } };
    expect(await createRazorpayLink(link, settings, async () => new Response("no", { status: 400 }))).toEqual({ ok: false });
    expect(
      await createRazorpayLink(link, settings, async () => {
        throw new Error("down");
      }),
    ).toEqual({ ok: false });
    expect(await createRazorpayLink(link, {}, vi.fn())).toEqual({ ok: false });
  });
});

describe("cancelRazorpayLink", () => {
  it("cancels by Razorpay's id and refuses anything else", async () => {
    const send = vi.fn(async () => Response.json({ status: "cancelled" }));
    expect(await cancelRazorpayLink("plink_Abc123", settings, send)).toBe(true);
    expect((send.mock.calls[0] as unknown as [string])[0]).toBe("http://razorpay.test/v1/payment_links/plink_Abc123/cancel");
    expect(await cancelRazorpayLink("../../oops", settings, send)).toBe(false);
  });
});

describe("signatureIsValid", () => {
  const body = '{"event":"payment_link.paid"}';
  it("accepts Razorpay's signature of the exact body", () => {
    expect(signatureIsValid(body, sign(body), settings)).toBe(true);
  });
  it("refuses a wrong secret, a changed body, or no signature", () => {
    expect(signatureIsValid(body, sign(body, "other"), settings)).toBe(false);
    expect(signatureIsValid(`${body} `, sign(body), settings)).toBe(false);
    expect(signatureIsValid(body, null, settings)).toBe(false);
    expect(signatureIsValid(body, "zz", settings)).toBe(false);
    expect(signatureIsValid(body, sign(body), {})).toBe(false);
  });
});

describe("readRazorpayMessage", () => {
  const paid = {
    event: "payment_link.paid",
    payload: {
      payment_link: { entity: { id: "plink_Abc123", reference_id: ours, amount_paid: 50000, status: "paid" } },
      payment: { entity: { id: "pay_Xyz789", amount: 50000, method: "upi" } },
    },
  };
  it("reads a paid link", () => {
    expect(readRazorpayMessage(paid)).toEqual({
      kind: "paid",
      linkId: ours,
      razorpayId: "plink_Abc123",
      paymentReference: "pay_Xyz789",
      amountPaise: 50000,
      paidOn: null,
    });
  });
  it("dates the payment by when the family paid, in India", () => {
    // 15 Dec 2026, 20:00 UTC is already 16 Dec in India.
    const at = Date.UTC(2026, 11, 15, 20, 0) / 1000;
    const late = { ...paid, payload: { ...paid.payload, payment: { entity: { ...paid.payload.payment.entity, created_at: at } } } };
    expect(readRazorpayMessage(late)).toMatchObject({ kind: "paid", paidOn: "2026-12-16" });
  });
  it("reads expired and cancelled links", () => {
    const expired = { event: "payment_link.expired", payload: { payment_link: paid.payload.payment_link } };
    expect(readRazorpayMessage(expired)).toMatchObject({ kind: "closed", status: "expired" });
  });
  it("ignores other events and links that are not ours", () => {
    expect(readRazorpayMessage({ ...paid, event: "payment.captured" })).toEqual({ kind: "ignored" });
    const notOurs = { ...paid, payload: { ...paid.payload, payment_link: { entity: { id: "plink_1", reference_id: "INV-7" } } } };
    expect(readRazorpayMessage(notOurs)).toEqual({ kind: "ignored" });
    expect(readRazorpayMessage("nonsense")).toEqual({ kind: "ignored" });
  });
});
