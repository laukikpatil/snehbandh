import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SitePhoto } from "@/components/SitePhoto";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listEvents, listPhotos, listTeam } from "@/lib/content/contentData";
import { photoUrl } from "@/lib/content/publicContent";
import { listRoomTypes } from "@/lib/rooms/roomData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { ListItem, SavedNotice } from "../ListItems";
import { PhotoUploadForm } from "../PhotoUploadForm";
import { WebsiteScreen } from "../WebsiteScreen";

export default async function PhotosPage({ params, searchParams }: PageProps<"/[lang]/admin/website/photos">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} dict={dict.admin} searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({
  lang,
  dict,
  searchParams,
}: {
  lang: string;
  dict: Dictionary["admin"];
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireStaff(lang);
  const [photos, types, team, events, query] = await Promise.all([
    listPhotos(),
    listRoomTypes(),
    listTeam(),
    listEvents(),
    searchParams,
  ]);
  const text = dict.website.photos;
  const places = [
    { value: "home", label: text.places.home },
    { value: "gallery", label: text.places.gallery },
    ...types.filter((t) => t.active).map((t) => ({ value: `room:${t.id}`, label: text.places.room.replace("{name}", t.name) })),
  ];
  const typeNames = new Map(types.map((t) => [t.id, t.name]));
  const teamNames = new Map(team.map((m) => [m.id, m.name]));
  const eventNames = new Map(events.map((e) => [e.id, e.title]));
  const where = (p: (typeof photos)[number]) =>
    p.place === "room"
      ? text.places.room.replace("{name}", typeNames.get(p.room_type_id ?? "") ?? "")
      : p.place === "team"
        ? text.places.team.replace("{name}", teamNames.get(p.team_member_id ?? "") ?? "")
        : p.place === "event"
          ? text.places.event.replace("{name}", eventNames.get(p.event_id ?? "") ?? "")
          : text.places[p.place];
  return (
    <WebsiteScreen lang={lang} dict={dict} me={me} heading={text.heading} intro={text.intro}>
      <SavedNotice show={query.saved === "1"} text={dict.website.saved} />
      <section aria-labelledby="upload-heading" className="mt-6 rounded-xl border-2 border-sand bg-white p-4">
        <h2 id="upload-heading" className="text-2xl font-bold text-leaf-dark">
          {text.uploadHeading}
        </h2>
        <PhotoUploadForm lang={lang} dict={dict} places={places} />
      </section>
      {photos.length === 0 ? (
        <p className="mt-6 text-lg">{text.none}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {photos.map((p) => (
            <ListItem
              key={p.id}
              title={p.alt_text}
              detail={where(p)}
              hidden={!p.active}
              hiddenLabel={text.hidden}
              href={`/${lang}/admin/website/photos/${p.id}`}
              linkText={text.edit}
              linkLabel={text.editLabel.replace("{name}", p.alt_text)}
              picture={
                <div className="w-28 shrink-0">
                  <SitePhoto photo={{ src: photoUrl(p.path), alt: "" }} className="h-20" />
                </div>
              }
            />
          ))}
        </ul>
      )}
    </WebsiteScreen>
  );
}
