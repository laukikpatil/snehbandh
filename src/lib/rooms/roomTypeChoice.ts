import { z } from "zod";
import { roomTypes as placeholderTypes } from "@/content/rooms";
import type { Dictionary } from "@/i18n/dictionaries";

// Which room types visitors see: the ones staff added, or the marked
// placeholders until there are any. Kept apart from the database fetch so it
// can be used and tested anywhere.

export type PublicRoomType = {
  id: string;
  name: string;
  description: string;
  fromPerDay: number | null;
  fromPerMonth: number | null;
  placeholder: boolean;
};

export const roomTypeRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  from_per_day: z.number().nullable(),
  from_per_month: z.number().nullable(),
});

export type RoomTypeRow = z.infer<typeof roomTypeRowSchema>;

/** The database rows if there are any, otherwise the placeholders. */
export function choosePublicRoomTypes(
  rows: RoomTypeRow[] | null,
  dict: Dictionary,
): PublicRoomType[] {
  if (rows && rows.length > 0) {
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      fromPerDay: row.from_per_day,
      fromPerMonth: row.from_per_month,
      placeholder: false,
    }));
  }
  return placeholderTypes.map((type) => ({
    id: type.id,
    name: dict.rooms.types[type.id].name,
    description: dict.rooms.types[type.id].description,
    fromPerDay: type.fromPerDay,
    fromPerMonth: type.fromPerMonth,
    placeholder: true,
  }));
}

