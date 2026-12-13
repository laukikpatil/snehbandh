import "server-only";
import { organisation } from "@/content/organisation";
import type { Dictionary } from "@/i18n/dictionaries";
import { deliver } from "@/lib/delivery";
import { buildVisitEmail } from "@/lib/email/visitEmail";
import type { SubmitResult } from "@/lib/forms/formState";
import { visitWhatsAppText } from "@/lib/whatsappText";
import { parseVisit } from "./visit";

const defaultSteps = { deliver, now: () => new Date() };
export type SubmitVisitSteps = typeof defaultSteps;

/** Checks a visit request, then saves it and emails the NGO inbox. */
export async function submitVisit(
  input: unknown,
  dict: Dictionary,
  steps: SubmitVisitSteps = defaultSteps,
): Promise<SubmitResult> {
  const now = steps.now();
  const parsed = parseVisit(input, now);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors };
  const { visit } = parsed;

  const delivered = await steps.deliver({
    table: "visit_requests",
    row: {
      facility_id: organisation.facilityId,
      name: visit.name,
      phone: visit.phone,
      visit_date: visit.visitDate,
      time_of_day: visit.timeOfDay,
      visitors: visit.visitors,
      consent_at: now.toISOString(),
      consent_text: dict.visit.consent,
    },
    email: buildVisitEmail(visit, dict),
  });
  return delivered
    ? { status: "sent", whatsappText: visitWhatsAppText(visit, dict) }
    : { status: "failed" };
}
