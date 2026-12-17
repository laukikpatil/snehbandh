import "server-only";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import { createStaffClient } from "@/lib/supabase/server";
import {
  enquiryStatuses,
  openEnquiry,
  openVisit,
  openVolunteer,
  visitStatuses,
  volunteerStatuses,
  type EnquiryStatus,
  type InboxKind,
  type VisitStatus,
  type VolunteerStatus,
} from "./statuses";

// Reading and handling enquiries, visit requests and their notes as the
// signed-in staff member. The database refuses anything they may not do.

export type SaveResult = "saved" | "notAllowed" | "failed";

const enquirySchema = z.object({
  id: z.string(),
  created_at: z.string(),
  name: z.string(),
  phone: z.string(),
  stay_for: z.string(),
  stay_length: z.string(),
  preferred_dates: z.string().nullable(),
  room_type: z.string(),
  message: z.string().nullable(),
  status: z.enum(enquiryStatuses),
  decline_reason: z.string().nullable(),
});

const visitSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  name: z.string(),
  phone: z.string(),
  visit_date: z.string(),
  time_of_day: z.string(),
  visitors: z.number(),
  status: z.enum(visitStatuses),
});

const volunteerSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  name: z.string(),
  phone: z.string(),
  email: z.string().nullable(),
  help_with: z.array(z.string()),
  availability: z.string(),
  message: z.string().nullable(),
  status: z.enum(volunteerStatuses),
});

const noteSchema = z.object({
  id: z.string(),
  body: z.string(),
  written_by: z.string(),
  created_at: z.string(),
});

export type EnquiryRow = z.infer<typeof enquirySchema>;
export type VisitRow = z.infer<typeof visitSchema>;
export type VolunteerRow = z.infer<typeof volunteerSchema>;
export type NoteRow = z.infer<typeof noteSchema>;

const enquiryColumns =
  "id, created_at, name, phone, stay_for, stay_length, preferred_dates, room_type, message, status, decline_reason";
const visitColumns = "id, created_at, name, phone, visit_date, time_of_day, visitors, status";
const volunteerColumns = "id, created_at, name, phone, email, help_with, availability, message, status";

const noteColumn: Record<InboxKind, string> = {
  enquiry: "enquiry_id",
  visit: "visit_request_id",
  volunteer: "volunteer_id",
};

const isId = (id: string) => z.uuid().safeParse(id).success;

export async function listEnquiries(onlyOpen: boolean): Promise<EnquiryRow[]> {
  const supabase = await createStaffClient();
  let query = supabase
    .from("enquiries")
    .select(enquiryColumns)
    .eq("facility_id", organisation.facilityId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (onlyOpen) query = query.in("status", [...openEnquiry]);
  const { data, error } = await query;
  if (error) throw new Error(`Could not read enquiries (${error.code})`);
  return z.array(enquirySchema).parse(data);
}

export async function listVisits(onlyOpen: boolean): Promise<VisitRow[]> {
  const supabase = await createStaffClient();
  let query = supabase
    .from("visit_requests")
    .select(visitColumns)
    .eq("facility_id", organisation.facilityId)
    .order("visit_date", { ascending: onlyOpen })
    .order("created_at", { ascending: false })
    .limit(200);
  if (onlyOpen) query = query.in("status", [...openVisit]);
  const { data, error } = await query;
  if (error) throw new Error(`Could not read visit requests (${error.code})`);
  return z.array(visitSchema).parse(data);
}

export async function listVolunteers(onlyOpen: boolean): Promise<VolunteerRow[]> {
  const supabase = await createStaffClient();
  let query = supabase
    .from("volunteers")
    .select(volunteerColumns)
    .eq("facility_id", organisation.facilityId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (onlyOpen) query = query.in("status", [...openVolunteer]);
  const { data, error } = await query;
  if (error) throw new Error(`Could not read volunteer sign-ups (${error.code})`);
  return z.array(volunteerSchema).parse(data);
}

async function notesFor(kind: InboxKind, id: string): Promise<NoteRow[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("inbox_notes")
    .select("id, body, written_by, created_at")
    .eq(noteColumn[kind], id)
    .order("created_at");
  if (error) throw new Error(`Could not read notes (${error.code})`);
  return z.array(noteSchema).parse(data);
}

export async function getEnquiry(id: string): Promise<{ enquiry: EnquiryRow; notes: NoteRow[] } | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("enquiries").select(enquiryColumns).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not read the enquiry (${error.code})`);
  if (!data) return null;
  return { enquiry: enquirySchema.parse(data), notes: await notesFor("enquiry", id) };
}

export async function getVisit(id: string): Promise<{ visit: VisitRow; notes: NoteRow[] } | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("visit_requests").select(visitColumns).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not read the visit request (${error.code})`);
  if (!data) return null;
  return { visit: visitSchema.parse(data), notes: await notesFor("visit", id) };
}

export async function getVolunteer(id: string): Promise<{ volunteer: VolunteerRow; notes: NoteRow[] } | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("volunteers").select(volunteerColumns).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not read the volunteer sign-up (${error.code})`);
  if (!data) return null;
  return { volunteer: volunteerSchema.parse(data), notes: await notesFor("volunteer", id) };
}

function result(error: { code?: string } | null, changed: number): SaveResult {
  if (error?.code === "42501") return "notAllowed";
  if (error) return "failed";
  return changed === 0 ? "notAllowed" : "saved";
}

export async function setEnquiryStatus(id: string, status: EnquiryStatus, reason: string | null): Promise<SaveResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const change = status === "declined" ? { status, decline_reason: reason } : { status };
  const { data, error } = await supabase.from("enquiries").update(change).eq("id", id).select("id");
  return result(error, (data ?? []).length);
}

export async function setVisitStatus(id: string, status: VisitStatus): Promise<SaveResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("visit_requests").update({ status }).eq("id", id).select("id");
  return result(error, (data ?? []).length);
}

export async function setVolunteerStatus(id: string, status: VolunteerStatus): Promise<SaveResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("volunteers").update({ status }).eq("id", id).select("id");
  return result(error, (data ?? []).length);
}

export async function addNote(kind: InboxKind, id: string, body: string): Promise<SaveResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { error } = await supabase
    .from("inbox_notes")
    .insert({ [noteColumn[kind]]: id, body });
  return result(error, 1);
}

/** How many new enquiries, visit requests and volunteer sign-ups are waiting, for the Today screen. */
export async function newCounts(): Promise<{ enquiries: number; visits: number; volunteers: number }> {
  const supabase = await createStaffClient();
  const count = async (table: "enquiries" | "visit_requests" | "volunteers") => {
    const { count: n, error } = await supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("facility_id", organisation.facilityId)
      .eq("status", "new");
    if (error) throw new Error(`Could not count ${table} (${error.code})`);
    return n ?? 0;
  };
  const [enquiries, visits, volunteers] = await Promise.all([
    count("enquiries"),
    count("visit_requests"),
    count("volunteers"),
  ]);
  return { enquiries, visits, volunteers };
}
