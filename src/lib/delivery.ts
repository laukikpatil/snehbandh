import "server-only";
import { insertRow, markAlertSent, type Table } from "@/lib/db/rows";
import type { EmailMessage } from "@/lib/email/enquiryEmail";
import { sendToInbox } from "@/lib/email/sendEmail";

export type Delivery = { table: Table; row: Record<string, unknown>; email: EmailMessage };

const defaultSteps = { insertRow, sendToInbox, markAlertSent };
export type DeliverySteps = typeof defaultSteps;

/**
 * Gets a form's details to the NGO by two routes: saved in the database and
 * emailed to the shared inbox. Returns true if either route worked, so one
 * service being down does not lose the request.
 */
export async function deliver(d: Delivery, steps: DeliverySteps = defaultSteps): Promise<boolean> {
  const saved = await steps.insertRow(d.table, d.row);
  const emailed = await steps.sendToInbox(d.email);
  if (saved.ok && emailed.ok) await steps.markAlertSent(d.table, saved.id);
  return saved.ok || emailed.ok;
}
