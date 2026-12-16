import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import {
  buildSiteContent,
  eventRowSchema,
  faqRowSchema,
  photoRowSchema,
  teamRowSchema,
  textRowSchema,
  type ContentRows,
  type SiteContent,
} from "./siteContent";

// Reads the website content visitors see, cached and refreshed as soon as
// staff change anything (updateTag(SITE_CONTENT_TAG)).

export const SITE_CONTENT_TAG = "site-content";

/** The address a stored photo is shown from. */
export function photoUrl(path: string): string {
  return `${process.env.SUPABASE_URL ?? ""}/storage/v1/object/public/photos/${encodeURIComponent(path)}`;
}

async function contentRows(facilityId: string): Promise<ContentRows | null> {
  "use cache";
  cacheTag(SITE_CONTENT_TAG);
  cacheLife("minutes");
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const read = async <T,>(table: string, select: string, schema: z.ZodType<T>, extra: Record<string, string> = {}) => {
    const query = new URLSearchParams({ select, facility_id: `eq.${facilityId}`, ...extra });
    const response = await fetch(`${url}/rest/v1/${table}?${query}`, { headers: { apikey: key } });
    if (!response.ok) throw new Error(`${table}: ${response.status}`);
    return z.array(schema).parse(await response.json());
  };
  try {
    const [text, faq, team, photos, events] = await Promise.all([
      read("site_text", "key,value", textRowSchema),
      read("faq_items", "id,question,answer,sort_order", faqRowSchema, { active: "is.true", order: "sort_order.asc,id.asc" }),
      read("team_members", "id,name,role,sort_order", teamRowSchema, { active: "is.true", order: "sort_order.asc,id.asc" }),
      read("photos", "id,path,place,room_type_id,team_member_id,event_id,alt_text,sort_order", photoRowSchema, {
        active: "is.true",
        order: "sort_order.asc,id.asc",
      }),
      read("events", "id,title,event_date,start_time,end_time,place,description,cancelled", eventRowSchema, {
        active: "is.true",
        order: "event_date.asc",
      }),
    ]);
    return { text, faq, team, photos, events };
  } catch {
    // If the database cannot be reached, the placeholders are shown instead.
    return null;
  }
}

export async function siteContent(): Promise<SiteContent> {
  return buildSiteContent(await contentRows(organisation.facilityId), organisation, photoUrl);
}
