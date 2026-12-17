import { z } from "zod";
import type { Organisation } from "@/content/organisation";
import { shortTime, type PublicEvent } from "./events";
import type { TextKey } from "./textFields";

// What visitors see, put together from the database rows staff edit, with
// src/content/organisation.ts as the fallback for anything not given yet.

export const textRowSchema = z.object({ key: z.string(), value: z.string() });
export const faqRowSchema = z.object({ id: z.string(), question: z.string(), answer: z.string(), sort_order: z.number() });
export const teamRowSchema = z.object({ id: z.string(), name: z.string(), role: z.string(), sort_order: z.number() });
export const photoRowSchema = z.object({
  id: z.string(),
  path: z.string(),
  place: z.enum(["home", "gallery", "room", "team", "event"]),
  room_type_id: z.string().nullable(),
  team_member_id: z.string().nullable(),
  event_id: z.string().nullable().optional(),
  alt_text: z.string(),
  sort_order: z.number(),
});

export const eventRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  event_date: z.string(),
  start_time: z.string().nullable(),
  end_time: z.string().nullable(),
  place: z.string(),
  description: z.string(),
  cancelled: z.boolean(),
});

export type ContentRows = {
  text: z.infer<typeof textRowSchema>[];
  faq: z.infer<typeof faqRowSchema>[];
  team: z.infer<typeof teamRowSchema>[];
  photos: z.infer<typeof photoRowSchema>[];
  /** Missing when the events could not be read. */
  events?: z.infer<typeof eventRowSchema>[];
};

export type Photo = { src: string; alt: string };

export type SiteContent = {
  phones: string[];
  whatsapp: string | null;
  email: string | null;
  text: Partial<Record<Exclude<TextKey, "phone_main" | "phone_other" | "whatsapp" | "email">, string>>;
  /** Null until staff add questions: the page then shows its draft answers. */
  faq: { id: string; question: string; answer: string }[] | null;
  /** Null until staff add team members: the page then shows placeholders. */
  team: { id: string; name: string; role: string; photo: Photo | null }[] | null;
  homePhoto: Photo | null;
  gallery: Photo[];
  roomPhotos: Record<string, Photo>;
  /** Every shown event, in no particular order; see splitEvents. */
  events: PublicEvent[];
};

const byOrder = <T extends { sort_order: number }>(a: T, b: T) => a.sort_order - b.sort_order;

/** `photoUrl` turns a stored file name into the address it is shown from. */
export function buildSiteContent(
  rows: ContentRows | null,
  organisation: Organisation,
  photoUrl: (path: string) => string,
): SiteContent {
  const text = new Map((rows?.text ?? []).filter((r) => r.value.trim() !== "").map((r) => [r.key, r.value]));
  const photos = [...(rows?.photos ?? [])].sort(byOrder);
  const photo = (p: (typeof photos)[number]): Photo => ({ src: photoUrl(p.path), alt: p.alt_text });
  const firstFor = (match: (p: (typeof photos)[number]) => boolean) => {
    const found = photos.find(match);
    return found ? photo(found) : null;
  };
  const phones = [text.get("phone_main"), text.get("phone_other")].filter((p): p is string => Boolean(p));
  const faq = [...(rows?.faq ?? [])].sort(byOrder);
  const team = [...(rows?.team ?? [])].sort(byOrder);
  const roomPhotos: Record<string, Photo> = {};
  for (const p of photos) if (p.place === "room" && p.room_type_id && !roomPhotos[p.room_type_id]) roomPhotos[p.room_type_id] = photo(p);
  const pageText: SiteContent["text"] = {};
  for (const key of [
    "visiting_hours",
    "directions_road",
    "directions_rail",
    "home_intro",
    "about_story",
    "about_mission",
  ] as const) {
    const value = text.get(key);
    if (value) pageText[key] = value;
  }

  return {
    phones: phones.length ? phones : organisation.phones,
    whatsapp: text.get("whatsapp") ?? organisation.whatsapp,
    email: text.get("email") ?? organisation.email,
    text: pageText,
    faq: faq.length ? faq.map(({ id, question, answer }) => ({ id, question, answer })) : null,
    team: team.length
      ? team.map(({ id, name, role }) => ({ id, name, role, photo: firstFor((p) => p.place === "team" && p.team_member_id === id) }))
      : null,
    homePhoto: firstFor((p) => p.place === "home"),
    gallery: photos.filter((p) => p.place === "gallery").map(photo),
    roomPhotos,
    events: (rows?.events ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      date: e.event_date,
      startTime: shortTime(e.start_time),
      endTime: shortTime(e.end_time),
      place: e.place,
      description: e.description,
      cancelled: e.cancelled,
      photo: firstFor((p) => p.place === "event" && p.event_id === e.id),
    })),
  };
}

/** Text with blank lines between paragraphs, split for display. */
export function paragraphs(value: string): string[] {
  return value
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
