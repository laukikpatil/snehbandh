import "server-only";
import { organisation } from "@/content/organisation";
import type { Dictionary } from "@/i18n/dictionaries";
import { deliver } from "@/lib/delivery";
import { buildVolunteerEmail } from "@/lib/email/volunteerEmail";
import type { SubmitResult } from "@/lib/forms/formState";
import { volunteerWhatsAppText } from "@/lib/whatsappText";
import { parseVolunteer } from "./volunteer";

const defaultSteps = { deliver, now: () => new Date() };
export type SubmitVolunteerSteps = typeof defaultSteps;

/** Checks a volunteer sign-up, then saves it and emails the NGO inbox. */
export async function submitVolunteer(
  input: unknown,
  dict: Dictionary,
  steps: SubmitVolunteerSteps = defaultSteps,
): Promise<SubmitResult> {
  const parsed = parseVolunteer(input);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors };
  const { volunteer } = parsed;

  const delivered = await steps.deliver({
    table: "volunteers",
    row: {
      facility_id: organisation.facilityId,
      name: volunteer.name,
      phone: volunteer.phone,
      email: volunteer.email ?? null,
      help_with: volunteer.helpWith,
      availability: volunteer.availability,
      message: volunteer.message ?? null,
      consent_at: steps.now().toISOString(),
      consent_text: dict.volunteer.consent,
    },
    email: buildVolunteerEmail(volunteer, dict),
  });
  return delivered
    ? { status: "sent", whatsappText: volunteerWhatsAppText(volunteer, dict) }
    : { status: "failed" };
}
