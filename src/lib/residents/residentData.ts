import "server-only";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import { createStaffClient } from "@/lib/supabase/server";
import type { Contact, NewResident, ResidentDetails } from "./residentForm";
import { summarise, type ResidentStay, type ResidentSummary } from "./residentState";

// Reading and changing resident records as the signed-in staff member. The
// database refuses anything their role does not allow and keeps personal
// details out of the change log.

export type SaveResult = "saved" | "notAllowed" | "alreadyLinked" | "detailsRemoved" | "failed";

function saveResult(error: { code?: string; hint?: string } | null): SaveResult {
  if (!error) return "saved";
  if (error.code === "42501") return "notAllowed";
  if (error.hint === "already_linked") return "alreadyLinked";
  if (error.hint === "details_removed") return "detailsRemoved";
  return "failed";
}

const residentSchema = z.object({
  id: z.string(),
  full_name: z.string(),
  phone: z.string().nullable(),
  id_type: z.enum(["aadhaar", "pan", "passport", "voter_id", "driving_licence", "other"]).nullable(),
  id_last4: z.string().nullable(),
  consent_text: z.string(),
  consent_given_on: z.string(),
  consent_recorded_by: z.string(),
  details_removed_on: z.string().nullable(),
  removal_reason: z.enum(["request", "keeping_period"]).nullable(),
});

export type Resident = z.infer<typeof residentSchema>;

const contactSchema = z.object({
  id: z.string(),
  resident_id: z.string(),
  name: z.string(),
  relationship: z.string(),
  phone: z.string(),
  active: z.boolean(),
});

export type EmergencyContact = z.infer<typeof contactSchema>;

const stayRowSchema: z.ZodType<ResidentStay> = z.object({
  id: z.string(),
  resident_id: z.string().nullable(),
  bed_id: z.string(),
  arrival: z.string(),
  departure: z.string().nullable(),
  status: z.enum(["reserved", "checked_in", "checked_out", "cancelled"]),
});


const residentColumns =
  "id, full_name, phone, id_type, id_last4, consent_text, consent_given_on, consent_recorded_by, details_removed_on, removal_reason";
const isId = (id: string) => z.uuid().safeParse(id).success;

export type { ResidentStay, ResidentSummary };

export async function listResidents(): Promise<ResidentSummary[]> {
  const supabase = await createStaffClient();
  const [residents, stays] = await Promise.all([
    supabase.from("residents").select("id, full_name").eq("facility_id", organisation.facilityId).order("full_name").limit(1000),
    supabase
      .from("bookings")
      .select("id, resident_id, bed_id, arrival, departure, status")
      .eq("facility_id", organisation.facilityId)
      .not("resident_id", "is", null)
      .in("status", ["reserved", "checked_in"])
      .limit(1000),
  ]);
  if (residents.error) throw new Error(`Could not read residents (${residents.error.code})`);
  if (stays.error) throw new Error(`Could not read stays (${stays.error.code})`);
  const rows = z.array(z.object({ id: z.string(), full_name: z.string() })).parse(residents.data);
  const liveStays = z.array(stayRowSchema).parse(stays.data);
  return rows.map((r) => summarise(r, liveStays));
}

export async function getResident(
  id: string,
): Promise<{ resident: Resident; contacts: EmergencyContact[]; stays: ResidentStay[] } | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const [resident, contacts, stays] = await Promise.all([
    supabase.from("residents").select(residentColumns).eq("id", id).maybeSingle(),
    supabase
      .from("emergency_contacts")
      .select("id, resident_id, name, relationship, phone, active")
      .eq("resident_id", id)
      .eq("active", true)
      .order("sort_order")
      .order("created_at"),
    supabase
      .from("bookings")
      .select("id, resident_id, bed_id, arrival, departure, status")
      .eq("resident_id", id)
      .order("arrival", { ascending: false }),
  ]);
  if (resident.error) throw new Error(`Could not read the resident (${resident.error.code})`);
  if (contacts.error) throw new Error(`Could not read contacts (${contacts.error.code})`);
  if (stays.error) throw new Error(`Could not read stays (${stays.error.code})`);
  if (!resident.data) return null;
  return {
    resident: residentSchema.parse(resident.data),
    contacts: z.array(contactSchema).parse(contacts.data),
    stays: z.array(stayRowSchema).parse(stays.data),
  };
}

export async function getContact(id: string): Promise<EmergencyContact | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("emergency_contacts")
    .select("id, resident_id, name, relationship, phone, active")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not read the contact (${error.code})`);
  return data ? contactSchema.parse(data) : null;
}

/** Records a resident and their consent, and links the stay, in one step. */
export async function addResident(
  bookingId: string,
  resident: NewResident,
  consentText: string,
): Promise<{ result: SaveResult; id?: string }> {
  if (!isId(bookingId)) return { result: "notAllowed" };
  const supabase = await createStaffClient();
  const { data, error } = await supabase.rpc("add_resident", {
    p_booking_id: bookingId,
    p_full_name: resident.fullName,
    p_phone: resident.phone,
    p_id_type: resident.idType,
    p_id_last4: resident.idLast4,
    p_consent_text: consentText,
    p_consent_given_on: resident.consentDate,
  });
  if (error) return { result: saveResult(error) };
  return { result: "saved", id: z.string().parse(data) };
}

export async function updateResident(id: string, details: ResidentDetails): Promise<SaveResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("residents")
    .update({ full_name: details.fullName, phone: details.phone, id_type: details.idType, id_last4: details.idLast4 })
    .eq("id", id)
    .select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return saveResult(error);
}

export async function addContact(residentId: string, contact: Contact): Promise<SaveResult> {
  if (!isId(residentId)) return "notAllowed";
  const supabase = await createStaffClient();
  const { error } = await supabase.from("emergency_contacts").insert({
    resident_id: residentId,
    name: contact.name,
    relationship: contact.relationship,
    phone: contact.phone,
  });
  return saveResult(error);
}

export async function updateContact(id: string, change: Contact | { active: false }): Promise<SaveResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("emergency_contacts").update(change).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return saveResult(error);
}
