import type { Dictionary } from "@/i18n/dictionaries";
import { longDate } from "@/lib/dates";
import type { Visit } from "@/lib/visits/visit";
import type { EmailMessage } from "./enquiryEmail";

/** The plain-text email sent to the NGO inbox for each visit request. */
export function buildVisitEmail(visit: Visit, dict: Dictionary): EmailMessage {
  const labels = dict.visitEmail;
  const text = [
    labels.intro,
    "",
    `${labels.name}: ${visit.name}`,
    `${labels.phone}: ${visit.phone}`,
    `${labels.date}: ${longDate(visit.visitDate)}`,
    `${labels.timeOfDay}: ${dict.visit.times[visit.timeOfDay]}`,
    `${labels.visitors}: ${visit.visitors}`,
    "",
    labels.consent,
  ].join("\n");
  // Line breaks in a subject line can break an email, so the name is kept to one line.
  return { subject: labels.subject.replace("{name}", visit.name.replace(/\s+/g, " ")), text };
}
