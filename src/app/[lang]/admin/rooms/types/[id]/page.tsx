import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listRoomTypes } from "@/lib/rooms/roomData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";
import { RoomTypeForm } from "../../RoomTypeForm";
import { RoomsFormScreen } from "../../RoomsFormScreen";

export default async function EditRoomTypePage({ params }: PageProps<"/[lang]/admin/rooms/types/[id]">) {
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
  const type = canManageStaff(me.role) ? (await listRoomTypes()).find((t) => t.id === id) : undefined;
  const start: Record<string, string> = type
    ? {
        name: type.name,
        description: type.description,
        fromPerDay: type.fromPerDay === null ? "" : String(type.fromPerDay),
        fromPerMonth: type.fromPerMonth === null ? "" : String(type.fromPerMonth),
        sortOrder: String(type.sortOrder),
        active: type.active ? "yes" : "",
      }
    : {};
  return (
    <RoomsFormScreen lang={lang} dict={dict} me={me} heading={dict.rooms.typeForm.editHeading} found={Boolean(type)}>
      <RoomTypeForm lang={lang} dict={dict} id={id} start={start} />
    </RoomsFormScreen>
  );
}
