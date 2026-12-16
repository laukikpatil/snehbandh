import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import { createStaffClient } from "@/lib/supabase/server";
import type { EventInput, FaqInput, NewPhotoInput, PhotoInput, TeamInput } from "./contentForms";
import { textGroups, type TextGroup, type TextKey } from "./textFields";

// Reading and changing website content as the signed-in staff member. The
// database decides who may change what (active staff only).

export type ContentResult = "saved" | "notAllowed" | "failed";

function contentResult(error: { code?: string } | null): ContentResult {
  if (!error) return "saved";
  if (error.code === "42501") return "notAllowed";
  return "failed";
}

const isId = (id: string) => z.uuid().safeParse(id).success;
const facility = organisation.facilityId;

export async function readTexts(): Promise<Partial<Record<TextKey, string>>> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("site_text").select("key, value").eq("facility_id", facility);
  if (error) throw new Error(`Could not read the website text (${error.code})`);
  const rows = z.array(z.object({ key: z.string(), value: z.string() })).parse(data);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

/** Each saved piece of text's id and key, so the change log can name it. */
export async function listTextIds(): Promise<{ id: string; key: string }[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("site_text").select("id, key").eq("facility_id", facility);
  if (error) throw new Error(`Could not read the website text (${error.code})`);
  return z.array(z.object({ id: z.string(), key: z.string() })).parse(data);
}

/** Saves every field of a group; unchanged ones are left alone. */
export async function saveTexts(group: TextGroup, values: Record<TextKey, string>): Promise<ContentResult> {
  const supabase = await createStaffClient();
  const current = await readTexts();
  for (const key of textGroups[group]) {
    const value = values[key];
    if (current[key] === value || (current[key] === undefined && value === "")) continue;
    const { data, error } = await supabase
      .from("site_text")
      .update({ value })
      .eq("facility_id", facility)
      .eq("key", key)
      .select("key");
    if (error) return contentResult(error);
    if ((data ?? []).length > 0) continue;
    const inserted = await supabase.from("site_text").insert({ facility_id: facility, key, value });
    if (inserted.error) return contentResult(inserted.error);
  }
  return "saved";
}

const faqSchema = z.object({ id: z.string(), question: z.string(), answer: z.string(), sort_order: z.number(), active: z.boolean() });
const teamSchema = z.object({ id: z.string(), name: z.string(), role: z.string(), sort_order: z.number(), active: z.boolean() });
const photoSchema = z.object({
  id: z.string(),
  path: z.string(),
  place: z.enum(["home", "gallery", "room", "team", "event"]),
  room_type_id: z.string().nullable(),
  team_member_id: z.string().nullable(),
  event_id: z.string().nullable(),
  alt_text: z.string(),
  sort_order: z.number(),
  active: z.boolean(),
});

const eventSchema = z.object({
  id: z.string(),
  title: z.string(),
  event_date: z.string(),
  start_time: z.string().nullable(),
  end_time: z.string().nullable(),
  place: z.string(),
  description: z.string(),
  cancelled: z.boolean(),
  active: z.boolean(),
});

export type FaqItem = z.infer<typeof faqSchema>;
export type StoredEvent = z.infer<typeof eventSchema>;
export type TeamMember = z.infer<typeof teamSchema>;
export type StoredPhoto = z.infer<typeof photoSchema>;

async function list<T>(table: string, columns: string, schema: z.ZodType<T>): Promise<T[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from(table)
    .select(columns)
    .eq("facility_id", facility)
    .order("sort_order")
    .order("created_at");
  if (error) throw new Error(`Could not read ${table} (${error.code})`);
  return z.array(schema).parse(data);
}

export const listFaq = () => list("faq_items", "id, question, answer, sort_order, active", faqSchema);
export const listTeam = () => list("team_members", "id, name, role, sort_order, active", teamSchema);
export const listPhotos = () =>
  list("photos", "id, path, place, room_type_id, team_member_id, event_id, alt_text, sort_order, active", photoSchema);

/** All events, newest date first. */
export async function listEvents(): Promise<StoredEvent[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("events")
    .select("id, title, event_date, start_time, end_time, place, description, cancelled, active")
    .eq("facility_id", facility)
    .order("event_date", { ascending: false })
    .order("start_time", { ascending: false, nullsFirst: false });
  if (error) throw new Error(`Could not read events (${error.code})`);
  return z.array(eventSchema).parse(data);
}

async function save(table: string, id: string | null, row: Record<string, unknown>): Promise<ContentResult> {
  const supabase = await createStaffClient();
  if (id === null) {
    const { error } = await supabase.from(table).insert({ ...row, facility_id: facility });
    return contentResult(error);
  }
  if (!isId(id)) return "notAllowed";
  const { data, error } = await supabase.from(table).update(row).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return contentResult(error);
}

export const saveFaq = (id: string | null, input: FaqInput) =>
  save("faq_items", id, { question: input.question, answer: input.answer, sort_order: input.sortOrder, active: input.active });

export const saveTeamMember = (id: string | null, input: TeamInput) =>
  save("team_members", id, { name: input.name, role: input.role, sort_order: input.sortOrder, active: input.active });

export const saveEvent = (id: string | null, input: EventInput) =>
  save("events", id, {
    title: input.title,
    event_date: input.date,
    start_time: input.startTime,
    end_time: input.endTime,
    place: input.place,
    description: input.description,
    cancelled: input.cancelled,
    active: input.active,
  });

export const savePhoto = (id: string, input: PhotoInput) =>
  save("photos", id, { alt_text: input.altText, sort_order: input.sortOrder, active: input.active });

/** Copies the draft questions into the database so staff can correct them. */
export async function addFaqDrafts(items: { question: string; answer: string }[]): Promise<ContentResult> {
  const supabase = await createStaffClient();
  const { error } = await supabase.from("faq_items").insert(
    items.map((item, index) => ({
      facility_id: facility,
      question: item.question,
      answer: item.answer,
      sort_order: (index + 1) * 10,
      active: true,
    })),
  );
  return contentResult(error);
}

/** Stores a JPEG in the photos bucket and records where it is shown. */
export async function addPhoto(file: Blob, input: NewPhotoInput): Promise<ContentResult> {
  const supabase = await createStaffClient();
  const path = `${randomUUID()}.jpg`;
  // Sent as plain bytes (a Blob would be wrapped in a multipart form).
  const bytes = new Uint8Array(await file.arrayBuffer());
  const upload = await supabase.storage.from("photos").upload(path, bytes, { contentType: "image/jpeg", upsert: false });
  if (upload.error) return "failed";
  const { error } = await supabase.from("photos").insert({
    facility_id: facility,
    path,
    place: input.place,
    room_type_id: input.roomTypeId,
    team_member_id: input.teamMemberId,
    event_id: input.eventId,
    alt_text: input.altText,
    sort_order: 0,
  });
  // Without a record nothing would ever show or list the file, so remove it.
  if (error) await supabase.storage.from("photos").remove([path]);
  return contentResult(error);
}
