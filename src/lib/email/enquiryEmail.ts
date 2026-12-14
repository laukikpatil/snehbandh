import type { Dictionary } from "@/i18n/dictionaries";
import { NOT_SURE, type Enquiry } from "@/lib/enquiry";
import { choosePublicRoomTypes } from "@/lib/rooms/roomTypeChoice";

export type EmailMessage = { subject: string; text: string };

type RoomName = { id: string; name: string };

function roomName(roomType: string, dict: Dictionary, rooms: readonly RoomName[]): string {
  if (roomType === NOT_SURE) return dict.enquiry.roomNotSure;
  return rooms.find((room) => room.id === roomType)?.name ?? roomType;
}

/** The plain-text email sent to the NGO inbox for each stay enquiry. */
export function buildEnquiryEmail(
  enquiry: Enquiry,
  dict: Dictionary,
  rooms: readonly RoomName[] = choosePublicRoomTypes(null, dict),
): EmailMessage {
  const labels = dict.enquiryEmail;
  const or = (value: string | undefined) => value ?? labels.notGiven;
  // Line breaks in a subject line can break an email, so the name is kept to one line.
  const oneLineName = enquiry.name.replace(/\s+/g, " ");

  const text = [
    labels.intro,
    "",
    `${labels.name}: ${enquiry.name}`,
    `${labels.phone}: ${enquiry.phone}`,
    `${labels.stayFor}: ${dict.enquiry.stayFor[enquiry.stayFor]}`,
    `${labels.stayLength}: ${dict.enquiry.stayLength[enquiry.stayLength]}`,
    `${labels.preferredDates}: ${or(enquiry.preferredDates)}`,
    `${labels.roomType}: ${roomName(enquiry.roomType, dict, rooms)}`,
    "",
    `${labels.message}:`,
    or(enquiry.message),
    "",
    labels.consent,
  ].join("\n");

  return { subject: labels.subject.replace("{name}", oneLineName), text };
}
