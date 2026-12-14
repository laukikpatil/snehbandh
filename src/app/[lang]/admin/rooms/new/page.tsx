import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listRoomTypes } from "@/lib/rooms/roomData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";
import { RoomForm } from "../RoomForm";
import { RoomsFormScreen } from "../RoomsFormScreen";

export default async function NewRoomPage({ params }: PageProps<"/[lang]/admin/rooms/new">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function Screen({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const types = canManageStaff(me.role) ? await listRoomTypes() : [];
  return (
    <RoomsFormScreen
      lang={lang}
      dict={dict}
      me={me}
      heading={dict.rooms.roomForm.newHeading}
      found={types.length > 0}
    >
      <RoomForm lang={lang} dict={dict} id={null} start={{ beds: "1", active: "yes" }} types={types} />
    </RoomsFormScreen>
  );
}
