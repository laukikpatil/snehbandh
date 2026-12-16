import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { todayInIndia } from "@/lib/dates";

// Talking to Razorpay: creating and cancelling payment links, and checking
// that a message claiming a payment really came from Razorpay.
// Settings (see docs/SETTINGS.md): RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET,
// RAZORPAY_WEBHOOK_SECRET. Until all three are set, payment links are off.
// Never logs the customer's name or phone number.

type Settings = Record<string, string | undefined>;
const TIMEOUT_MS = 15_000;

function config(settings: Settings) {
  const keyId = settings.RAZORPAY_KEY_ID;
  const keySecret = settings.RAZORPAY_KEY_SECRET;
  const webhookSecret = settings.RAZORPAY_WEBHOOK_SECRET;
  if (!keyId || !keySecret || !webhookSecret) return null;
  const base = (settings.RAZORPAY_API_URL ?? "https://api.razorpay.com").replace(/\/+$/, "");
  const auth = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
  return { base, auth, webhookSecret };
}

/** Whether payment links are switched on (all three Razorpay settings present). */
export function razorpayEnabled(settings: Settings = process.env): boolean {
  return config(settings) !== null;
}

export type NewLink = {
  /** Our own id for the link, sent as Razorpay's reference_id (max 40 characters). */
  referenceId: string;
  /** Whole rupees. */
  amount: number;
  description: string;
  customer: { name: string; contact: string | null };
};

const createdSchema = z.object({ id: z.string().regex(/^plink_[A-Za-z0-9]+$/), short_url: z.string().url() });

export type CreateResult = { ok: true; razorpayId: string; shortUrl: string } | { ok: false };

/** Asks Razorpay for a payment link. Razorpay sends no SMS or email; staff share the link. */
export async function createRazorpayLink(
  link: NewLink,
  settings: Settings = process.env,
  send: typeof fetch = fetch,
): Promise<CreateResult> {
  const rz = config(settings);
  if (!rz) return { ok: false };
  const digits = (link.customer.contact ?? "").replace(/\D/g, "");
  const contact = digits.length === 10 ? `+91${digits}` : digits.length >= 8 && digits.length <= 14 ? `+${digits}` : undefined;
  try {
    const response = await send(`${rz.base}/v1/payment_links`, {
      method: "POST",
      headers: { Authorization: rz.auth, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: link.amount * 100,
        currency: "INR",
        accept_partial: false,
        description: link.description.slice(0, 2000),
        reference_id: link.referenceId,
        customer: contact ? { name: link.customer.name, contact } : { name: link.customer.name },
        notify: { sms: false, email: false },
        reminder_enable: false,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(`Razorpay refused the payment link (status ${response.status}).`);
      return { ok: false };
    }
    const parsed = createdSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) {
      console.error("Razorpay's answer about the payment link was not understood.");
      return { ok: false };
    }
    return { ok: true, razorpayId: parsed.data.id, shortUrl: parsed.data.short_url };
  } catch {
    console.error("Could not reach Razorpay to create the payment link.");
    return { ok: false };
  }
}

/** Cancels an unpaid link at Razorpay. False if Razorpay refused (for example, already paid). */
export async function cancelRazorpayLink(
  razorpayId: string,
  settings: Settings = process.env,
  send: typeof fetch = fetch,
): Promise<boolean> {
  const rz = config(settings);
  if (!rz || !/^plink_[A-Za-z0-9]+$/.test(razorpayId)) return false;
  try {
    const response = await send(`${rz.base}/v1/payment_links/${razorpayId}/cancel`, {
      method: "POST",
      headers: { Authorization: rz.auth, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) console.error(`Razorpay refused to cancel the payment link (status ${response.status}).`);
    return response.ok;
  } catch {
    console.error("Could not reach Razorpay to cancel the payment link.");
    return false;
  }
}

/** True only if `signature` is Razorpay's HMAC-SHA256 (hex) of the exact message body. */
export function signatureIsValid(rawBody: string, signature: string | null, settings: Settings = process.env): boolean {
  const rz = config(settings);
  if (!rz || !signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", rz.webhookSecret).update(rawBody, "utf8").digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

const linkEntity = z.object({
  id: z.string(),
  reference_id: z.string().nullable().optional(),
  amount_paid: z.number().int().optional(),
});

const messageSchema = z.object({
  event: z.string(),
  payload: z.object({
    payment_link: z.object({ entity: linkEntity }),
    payment: z
      .object({ entity: z.object({ id: z.string(), amount: z.number().int(), created_at: z.number().int().positive().optional() }) })
      .optional(),
  }),
});

export type RazorpayMessage =
  | { kind: "paid"; linkId: string; razorpayId: string; paymentReference: string; amountPaise: number; paidOn: string | null }
  | { kind: "closed"; linkId: string; razorpayId: string; status: "expired" | "cancelled" }
  | { kind: "ignored" };

const ourId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads a signed Razorpay message. Anything not about one of our links is ignored. */
export function readRazorpayMessage(body: unknown): RazorpayMessage {
  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) return { kind: "ignored" };
  const { event, payload } = parsed.data;
  const link = payload.payment_link.entity;
  const linkId = link.reference_id ?? "";
  if (!ourId.test(linkId)) return { kind: "ignored" };
  if (event === "payment_link.paid" && payload.payment) {
    return {
      kind: "paid",
      linkId,
      razorpayId: link.id,
      paymentReference: payload.payment.entity.id.slice(0, 60),
      amountPaise: link.amount_paid ?? payload.payment.entity.amount,
      // The day the family paid (in India), not the day the message arrived:
      // Razorpay may retry a message for up to a day.
      paidOn: payload.payment.entity.created_at ? todayInIndia(new Date(payload.payment.entity.created_at * 1000)) : null,
    };
  }
  if (event === "payment_link.expired") return { kind: "closed", linkId, razorpayId: link.id, status: "expired" };
  if (event === "payment_link.cancelled") return { kind: "closed", linkId, razorpayId: link.id, status: "cancelled" };
  return { kind: "ignored" };
}
