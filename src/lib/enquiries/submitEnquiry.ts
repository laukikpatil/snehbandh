import "server-only";
import { organisation } from "@/content/organisation";
import type { Dictionary } from "@/i18n/dictionaries";
import { buildEnquiryEmail } from "@/lib/email/enquiryEmail";
import { sendToInbox } from "@/lib/email/sendEmail";
import { parseEnquiry, type EnquiryErrorCode, type EnquiryField } from "@/lib/enquiry";
import { markAlertSent, saveEnquiry } from "./saveEnquiry";

export type SubmitResult =
  | { status: "sent" }
  | { status: "invalid"; errors: Partial<Record<EnquiryField, EnquiryErrorCode>> }
  | { status: "failed" };

const defaultSteps = { saveEnquiry, sendToInbox, markAlertSent, now: () => new Date() };
export type SubmitSteps = typeof defaultSteps;

/**
 * Handles a stay enquiry from the website: checks it, saves it, and emails
 * the NGO inbox. The visitor is told it was sent if it reached the NGO by
 * either route, so one service being down does not lose the enquiry.
 * If both fail, the visitor is asked to try again or to phone instead.
 */
export async function submitEnquiry(
  input: unknown,
  dict: Dictionary,
  steps: SubmitSteps = defaultSteps,
): Promise<SubmitResult> {
  const parsed = parseEnquiry(input);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors };
  const { enquiry } = parsed;

  const saved = await steps.saveEnquiry({
    enquiry,
    facilityId: organisation.facilityId,
    consentAt: steps.now(),
    consentText: dict.enquiry.consent,
  });
  const emailed = await steps.sendToInbox(buildEnquiryEmail(enquiry, dict));

  if (saved.ok && emailed.ok) await steps.markAlertSent(saved.id);
  return saved.ok || emailed.ok ? { status: "sent" } : { status: "failed" };
}
