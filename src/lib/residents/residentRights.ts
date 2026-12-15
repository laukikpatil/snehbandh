import "server-only";
import { z } from "zod";
import { createStaffClient } from "@/lib/supabase/server";

// A resident's rights over their data (India's DPDP Act): removing their
// personal details on request or once the keeping period (one year after
// their last stay) has ended. The database allows it only for super admins
// and never during a stay.

import type { RemovalReason } from "./removalReasons";

export { removalReasons, type RemovalReason } from "./removalReasons";
export type RemoveResult = "removed" | "notAllowed" | "liveStay" | "tooSoon" | "failed";

const isId = (id: string) => z.uuid().safeParse(id).success;

export async function removeResidentDetails(id: string, reason: RemovalReason): Promise<RemoveResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { error } = await supabase.rpc("remove_resident_details", { p_resident_id: id, p_reason: reason });
  if (!error) return "removed";
  if (error.code === "42501") return "notAllowed";
  if (error.hint === "live_stay") return "liveStay";
  if (error.hint === "too_soon") return "tooSoon";
  return "failed";
}

const dueSchema = z.array(z.object({ id: z.string(), full_name: z.string(), last_day: z.string() }));
export type PastKeeping = z.infer<typeof dueSchema>[number];

/** Residents whose details are still held a year after their last stay. */
export async function listPastKeeping(): Promise<PastKeeping[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.rpc("residents_past_keeping");
  if (error) throw new Error(`Could not read the keeping list (${error.code})`);
  return dueSchema.parse(data ?? []);
}
