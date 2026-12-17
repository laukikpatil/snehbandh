import type { Dictionary } from "@/i18n/dictionaries";
import type { Volunteer } from "@/lib/volunteers/volunteer";
import type { EmailMessage } from "./enquiryEmail";

/** The plain-text email sent to the NGO inbox for each volunteer sign-up. */
export function buildVolunteerEmail(volunteer: Volunteer, dict: Dictionary): EmailMessage {
  const labels = dict.volunteerEmail;
  const text = [
    labels.intro,
    "",
    `${labels.name}: ${volunteer.name}`,
    `${labels.phone}: ${volunteer.phone}`,
    `${labels.email}: ${volunteer.email ?? labels.notGiven}`,
    `${labels.helpWith}: ${volunteer.helpWith.map((h) => dict.volunteer.help[h]).join(", ")}`,
    `${labels.availability}: ${volunteer.availability}`,
    `${labels.message}: ${volunteer.message ?? labels.notGiven}`,
    "",
    labels.consent,
  ].join("\n");
  // Line breaks in a subject line can break an email, so the name is kept to one line.
  return { subject: labels.subject.replace("{name}", volunteer.name.replace(/\s+/g, " ")), text };
}
