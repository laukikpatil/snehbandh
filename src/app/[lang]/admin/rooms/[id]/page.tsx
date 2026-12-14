import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listRooms, listRoomTypes } from "@/lib/rooms/roomData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";
import { RoomForm } from "../RoomForm";
import { RoomsFormScreen } from "../RoomsFormScreen";

export default async function EditRoomPage({ params }: PageProps<"/[lang]/admin/rooms/[id]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} dict={dict.admin} params={params} />
    </Suspense>
  );
}

async function Screen({
  lang,
  dict,
  params,
}: {
  lang: string;
  dict: Dictionary["admin"];
  params: Promise<{ id: string }>;
}) {
  const me = await requireStaff(lang);
  const { id } = await params;
  const allowed = canManageStaff(me.role);
  const [types, rooms] = allowed ? await Promise.all([listRoomTypes(), listRooms()]) : [[], []];
  const room = rooms.find((r) => r.id === id);
  const start: Record<string, string> = room
    ? { label: room.label, roomTypeId: room.roomTypeId, beds: String(room.bedCount), active: room.active ? "yes" : "" }
    : {};
  const heading = dict.rooms.roomForm.editHeading.replace("{label}", room?.label ?? "");
  return (
    <RoomsFormScreen lang={lang} dict={dict} me={me} heading={heading} found={Boolean(room)}>
      <RoomForm lang={lang} dict={dict} id={id} start={start} types={types} />
    </RoomsFormScreen>
  );
}
