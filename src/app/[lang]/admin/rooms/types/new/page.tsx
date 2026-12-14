import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/staff/requireStaff";
import { RoomTypeForm } from "../../RoomTypeForm";
import { RoomsFormScreen } from "../../RoomsFormScreen";

export default async function NewRoomTypePage({ params }: PageProps<"/[lang]/admin/rooms/types/new">) {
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
  return (
    <RoomsFormScreen lang={lang} dict={dict} me={me} heading={dict.rooms.typeForm.newHeading}>
      <RoomTypeForm lang={lang} dict={dict} id={null} start={{ active: "yes" }} />
    </RoomsFormScreen>
  );
}
