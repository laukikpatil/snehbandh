import "server-only";
import type { EmailMessage } from "./enquiryEmail";

// Sends an email to the NGO's shared inbox through Resend.
// Settings (see docs/SETTINGS.md): RESEND_API_KEY, ENQUIRY_INBOX, EMAIL_FROM.

export type SendResult =
  | { ok: true; id: string }
  | { ok: false; reason: "notConfigured" | "rejected" | "unreachable" };

type Settings = Record<string, string | undefined>;

// RESEND_API_URL is only set by the browser tests, to point at a stand-in.
const RESEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;

export async function sendToInbox(
  message: EmailMessage,
  settings: Settings = process.env,
  send: typeof fetch = fetch,
): Promise<SendResult> {
  const apiKey = settings.RESEND_API_KEY;
  const to = settings.ENQUIRY_INBOX;
  const from = settings.EMAIL_FROM;
  if (!apiKey || !to || !from) {
    console.error("Email not sent: RESEND_API_KEY, ENQUIRY_INBOX or EMAIL_FROM is not set.");
    return { ok: false, reason: "notConfigured" };
  }

  let response: Response;
  try {
    response = await send(settings.RESEND_API_URL || RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: message.subject, text: message.text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // Only the fact of the failure is logged, never the enquiry itself.
    console.error("Email not sent: could not reach Resend.");
    return { ok: false, reason: "unreachable" };
  }

  if (!response.ok) {
    console.error(`Email not sent: Resend answered with status ${response.status}.`);
    return { ok: false, reason: "rejected" };
  }
  const body: unknown = await response.json().catch(() => null);
  const id =
    body && typeof body === "object" && "id" in body && typeof body.id === "string"
      ? body.id
      : "";
  return { ok: true, id };
}
