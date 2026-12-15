import "server-only";
import { z } from "zod";
import { createStaffClient } from "@/lib/supabase/server";
import type { HealthNotes } from "./healthNotesForm";
import type { SaveResult } from "./residentData";

// Reading and saving a resident's health notes as the signed-in staff member.
// The database shows and changes them only for care staff and super admins,
// whatever a screen asks for.

const notesSchema = z.object({
  doctor_name: z.string().nullable(),
  doctor_phone: z.string().nullable(),
  medicines: z.string().nullable(),
  allergies: z.string().nullable(),
  care_needs: z.string().nullable(),
  updated_at: z.string(),
  updated_by: z.string(),
});

export type StoredHealthNotes = z.infer<typeof notesSchema>;

const isId = (id: string) => z.uuid().safeParse(id).success;

/** The resident's notes, or null when there are none (or the person may not see them). */
export async function getHealthNotes(residentId: string): Promise<StoredHealthNotes | null> {
  if (!isId(residentId)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("health_notes")
    .select("doctor_name, doctor_phone, medicines, allergies, care_needs, updated_at, updated_by")
    .eq("id", residentId)
    .maybeSingle();
  if (error) throw new Error(`Could not read health notes (${error.code})`);
  return data ? notesSchema.parse(data) : null;
}

export async function saveHealthNotes(residentId: string, notes: HealthNotes): Promise<SaveResult> {
  if (!isId(residentId)) return "notAllowed";
  const supabase = await createStaffClient();
  const { error } = await supabase.rpc("save_health_notes", {
    p_resident_id: residentId,
    p_doctor_name: notes.doctorName,
    p_doctor_phone: notes.doctorPhone,
    p_medicines: notes.medicines,
    p_allergies: notes.allergies,
    p_care_needs: notes.careNeeds,
  });
  if (!error) return "saved";
  return error.code === "42501" ? "notAllowed" : "failed";
}
