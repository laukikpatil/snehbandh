import "server-only";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import { createStaffClient } from "@/lib/supabase/server";
import type { RoomInput, RoomTypeInput } from "./roomForms";

// Reading and changing room types, rooms and beds as the signed-in person.
// The database refuses anything their role does not allow.

export type SaveResult = "saved" | "duplicate" | "booked" | "notAllowed" | "failed";

function saveResult(error: { code?: string; hint?: string | null } | null): SaveResult {
  if (!error) return "saved";
  if (error.hint === "bed_booked") return "booked"; // a guest is booked into a bed being taken out of use
  if (error.code === "23505") return "duplicate";
  if (error.code === "42501") return "notAllowed";
  return "failed";
}

const roomTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  from_per_day: z.number().nullable(),
  from_per_month: z.number().nullable(),
  sort_order: z.number(),
  active: z.boolean(),
});

export type StaffRoomType = {
  id: string;
  name: string;
  description: string;
  fromPerDay: number | null;
  fromPerMonth: number | null;
  sortOrder: number;
  active: boolean;
};

const roomSchema = z.object({
  id: z.string(),
  label: z.string(),
  room_type_id: z.string(),
  status: z.enum(["available", "maintenance"]),
  active: z.boolean(),
  beds: z.array(z.object({ id: z.string(), label: z.string(), active: z.boolean() })),
});

export type RoomStatus = z.infer<typeof roomSchema>["status"];

export type StaffRoom = {
  id: string;
  label: string;
  roomTypeId: string;
  status: RoomStatus;
  active: boolean;
  bedCount: number;
  beds: { id: string; label: string; active: boolean }[];
};

export async function listRoomTypes(): Promise<StaffRoomType[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("room_types")
    .select("id, name, description, from_per_day, from_per_month, sort_order, active")
    .eq("facility_id", organisation.facilityId)
    .order("active", { ascending: false })
    .order("sort_order")
    .order("name");
  if (error) throw new Error(`Could not read room types (${error.code})`);
  return z.array(roomTypeSchema).parse(data).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    fromPerDay: row.from_per_day,
    fromPerMonth: row.from_per_month,
    sortOrder: row.sort_order,
    active: row.active,
  }));
}

export async function listRooms(): Promise<StaffRoom[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("rooms")
    .select("id, label, room_type_id, status, active, beds (id, label, active)")
    .eq("facility_id", organisation.facilityId)
    .order("active", { ascending: false })
    .order("label");
  if (error) throw new Error(`Could not read rooms (${error.code})`);
  return z.array(roomSchema).parse(data).map((row) => {
    const beds = [...row.beds].sort((a, b) => a.label.localeCompare(b.label));
    return {
      id: row.id,
      label: row.label,
      roomTypeId: row.room_type_id,
      status: row.status,
      active: row.active,
      bedCount: beds.filter((bed) => bed.active).length,
      beds,
    };
  });
}

export async function saveRoomType(id: string | null, input: RoomTypeInput): Promise<SaveResult> {
  const supabase = await createStaffClient();
  const row = {
    name: input.name,
    description: input.description,
    from_per_day: input.fromPerDay,
    from_per_month: input.fromPerMonth,
    sort_order: input.sortOrder,
    active: input.active,
  };
  if (id === null) {
    const { error } = await supabase.from("room_types").insert({ ...row, facility_id: organisation.facilityId });
    return saveResult(error);
  }
  const { data, error } = await supabase.from("room_types").update(row).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return saveResult(error);
}

export async function saveRoom(id: string | null, input: RoomInput): Promise<SaveResult> {
  const supabase = await createStaffClient();
  const { error } = await supabase.rpc("save_room", {
    p_id: id,
    p_room_type_id: input.roomTypeId,
    p_label: input.label,
    p_beds: input.beds,
    p_active: input.active,
  });
  return saveResult(error);
}

export async function setRoomStatus(id: string, status: RoomStatus): Promise<SaveResult> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("rooms").update({ status }).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return saveResult(error);
}
