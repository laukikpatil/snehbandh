import "server-only";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Enquiry } from "@/lib/enquiry";
import { buildEnquiryEmail } from "./enquiryEmail";
import { sendToInbox, type SendResult } from "./sendEmail";

/** Emails the NGO inbox about a stay enquiry that has already passed parseEnquiry. */
export function sendEnquiryAlert(enquiry: Enquiry, dict: Dictionary): Promise<SendResult> {
  return sendToInbox(buildEnquiryEmail(enquiry, dict));
}
