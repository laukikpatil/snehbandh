import "server-only";
import { organisation } from "@/content/organisation";
import type { Dictionary } from "@/i18n/dictionaries";
import { deliver } from "@/lib/delivery";
import { buildEnquiryEmail } from "@/lib/email/enquiryEmail";
import { parseEnquiry } from "@/lib/enquiry";
import { choosePublicRoomTypes } from "@/lib/rooms/roomTypeChoice";
import type { SubmitResult } from "@/lib/forms/formState";
import { enquiryWhatsAppText } from "@/lib/whatsappText";

const defaultSteps = { deliver, now: () => new Date() };
export type SubmitEnquirySteps = typeof defaultSteps;

/**
 * Checks a stay enquiry, then saves it and emails the NGO inbox. `rooms` are
 * the room types visitors could choose from (the placeholders by default).
 */
export async function submitEnquiry(
  input: unknown,
  dict: Dictionary,
  steps: SubmitEnquirySteps = defaultSteps,
  rooms: readonly { id: string; name: string }[] = choosePublicRoomTypes(null, dict),
): Promise<SubmitResult> {
  const parsed = parseEnquiry(input, rooms.map((room) => room.id));
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors };
  const { enquiry } = parsed;

  const delivered = await steps.deliver({
    table: "enquiries",
    row: {
      facility_id: organisation.facilityId,
      name: enquiry.name,
      phone: enquiry.phone,
      stay_for: enquiry.stayFor,
      stay_length: enquiry.stayLength,
      preferred_dates: enquiry.preferredDates ?? null,
      room_type: enquiry.roomType,
      message: enquiry.message ?? null,
      consent_at: steps.now().toISOString(),
      consent_text: dict.enquiry.consent,
    },
    email: buildEnquiryEmail(enquiry, dict, rooms),
  });
  return delivered
    ? { status: "sent", whatsappText: enquiryWhatsAppText(enquiry, dict) }
    : { status: "failed" };
}
