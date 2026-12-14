import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import type { Dictionary } from "@/i18n/dictionaries";
import { choosePublicRoomTypes, roomTypeRowSchema, type PublicRoomType, type RoomTypeRow } from "./roomTypeChoice";

// Fetches the room types visitors see (Rooms page, enquiry form and email)
// from the database, cached and refreshed when staff change them.

/** Refreshed whenever staff change a room type. */
export const ROOM_TYPES_TAG = "room-types";

async function activeRoomTypes(facilityId: string): Promise<RoomTypeRow[] | null> {
  "use cache";
  cacheTag(ROOM_TYPES_TAG);
  cacheLife("minutes");
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    const query = new URLSearchParams({
      select: "id,name,description,from_per_day,from_per_month",
      facility_id: `eq.${facilityId}`,
      order: "sort_order.asc,name.asc",
    });
    const response = await fetch(`${url}/rest/v1/room_types?${query}`, { headers: { apikey: key } });
    if (!response.ok) return null;
    return z.array(roomTypeRowSchema).parse(await response.json());
  } catch {
    // If the database cannot be reached, the placeholders are shown instead.
    return null;
  }
}

export type { PublicRoomType };

export async function publicRoomTypes(dict: Dictionary): Promise<PublicRoomType[]> {
  return choosePublicRoomTypes(await activeRoomTypes(organisation.facilityId), dict);
}
