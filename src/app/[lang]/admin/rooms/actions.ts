"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { readForm } from "@/lib/forms/runForm";
import { ROOM_TYPES_TAG } from "@/lib/rooms/publicRoomTypes";
import { saveRoom, saveRoomType, setRoomStatus, type RoomStatus, type SaveResult } from "@/lib/rooms/roomData";
import { parseRoom, parseRoomType, roomFields, roomTypeFields } from "@/lib/rooms/roomForms";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";

export type RoomFormState = {
  status: "idle" | "invalid" | "problem";
  errors: Partial<Record<string, string>>;
  values: Record<string, string>;
  attempt: number;
  result?: Exclude<SaveResult, "saved">;
};

export async function saveRoomTypeForm(
  lang: string,
  id: string | null,
  previous: RoomFormState,
  formData: FormData,
): Promise<RoomFormState> {
  const me = await requireStaff(lang);
  const values = readForm(formData, roomTypeFields);
  const attempt = previous.attempt + 1;
  if (!canManageStaff(me.role)) return { status: "problem", errors: {}, values, attempt, result: "notAllowed" };
  const parsed = parseRoomType(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await saveRoomType(id, parsed.value);
  if (result !== "saved") return { status: "problem", errors: {}, values, attempt, result };
  // The public Rooms page and enquiry form show the change straight away.
  updateTag(ROOM_TYPES_TAG);
  redirect(`/${lang}/admin/rooms?saved=type`);
}

export async function saveRoomForm(
  lang: string,
  id: string | null,
  previous: RoomFormState,
  formData: FormData,
): Promise<RoomFormState> {
  const me = await requireStaff(lang);
  const values = readForm(formData, roomFields);
  const attempt = previous.attempt + 1;
  if (!canManageStaff(me.role)) return { status: "problem", errors: {}, values, attempt, result: "notAllowed" };
  const parsed = parseRoom(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await saveRoom(id, parsed.value);
  if (result !== "saved") return { status: "problem", errors: {}, values, attempt, result };
  redirect(`/${lang}/admin/rooms?saved=room`);
}

export type StatusChangeState = { attempt: number; result?: Exclude<SaveResult, "saved"> };

export async function changeRoomStatus(
  lang: string,
  id: string,
  status: RoomStatus,
  previous: StatusChangeState,
): Promise<StatusChangeState> {
  await requireStaff(lang);
  const attempt = previous.attempt + 1;
  const result = await setRoomStatus(id, status);
  if (result !== "saved") return { attempt, result };
  refresh();
  return { attempt };
}
