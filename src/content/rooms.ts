import type { Dictionary } from "@/i18n/dictionaries";

// "From" prices per room type, in whole rupees. `null` shows on the site as
// a marked "to be added" placeholder. Names and descriptions live in the
// dictionary under rooms.types, using the same id.
// From phase 2 the room types will come from the database instead.
export type RoomType = {
  id: keyof Dictionary["rooms"]["types"];
  fromPerDay: number | null;
  fromPerMonth: number | null;
};

export const roomTypes: RoomType[] = [
  { id: "room1", fromPerDay: null, fromPerMonth: null },
  { id: "room2", fromPerDay: null, fromPerMonth: null },
  { id: "room3", fromPerDay: null, fromPerMonth: null },
];
