import type { Dictionary } from "@/i18n/dictionaries";
import { longDate } from "@/lib/dates";
import type { Enquiry } from "@/lib/enquiry";
import type { Visit } from "@/lib/visits/visit";
import type { Volunteer } from "@/lib/volunteers/volunteer";

// The message typed in for the visitor when they tap "Send on WhatsApp" on
// the confirmation screen. Only what they just entered, nothing more.

export function enquiryWhatsAppText(enquiry: Enquiry, dict: Dictionary): string {
  const labels = dict.enquiryEmail;
  return [
    dict.whatsapp.enquiry,
    `${labels.name}: ${enquiry.name}`,
    `${labels.stayFor}: ${dict.enquiry.stayFor[enquiry.stayFor]}`,
    `${labels.stayLength}: ${dict.enquiry.stayLength[enquiry.stayLength]}`,
    ...(enquiry.preferredDates ? [`${labels.preferredDates}: ${enquiry.preferredDates}`] : []),
  ].join("\n");
}

export function visitWhatsAppText(visit: Visit, dict: Dictionary): string {
  const labels = dict.visitEmail;
  return [
    dict.whatsapp.visit,
    `${labels.name}: ${visit.name}`,
    `${labels.date}: ${longDate(visit.visitDate)}`,
    `${labels.timeOfDay}: ${dict.visit.times[visit.timeOfDay]}`,
    `${labels.visitors}: ${visit.visitors}`,
  ].join("\n");
}

export function volunteerWhatsAppText(volunteer: Volunteer, dict: Dictionary): string {
  const labels = dict.volunteerEmail;
  return [
    dict.whatsapp.volunteer,
    `${labels.name}: ${volunteer.name}`,
    `${labels.helpWith}: ${volunteer.helpWith.map((h) => dict.volunteer.help[h]).join(", ")}`,
    `${labels.availability}: ${volunteer.availability}`,
  ].join("\n");
}
