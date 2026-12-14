import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { PageSection, PageTemplate } from "@/components/PageTemplate";
import {
  Missing,
  PlaceholderBlock,
  PlaceholderImage,
} from "@/components/Placeholder";
import { SitePhoto } from "@/components/SitePhoto";
import { isLocale } from "@/i18n/config";
import { siteContent } from "@/lib/content/publicContent";
import { getDictionary } from "@/i18n/dictionaries";
import { publicRoomTypes, type PublicRoomType } from "@/lib/rooms/publicRoomTypes";
import { pageMetadata } from "@/lib/seo";
import { formatRupees } from "@/lib/money";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/rooms">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "/rooms", {
    title: dict.rooms.title,
    description: dict.rooms.intro,
    siteName: dict.site.name,
  });
}

export default async function RoomsPage({ params }: PageProps<"/[lang]/rooms">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const { rooms, placeholder } = dict;
  const [roomTypes, { roomPhotos }] = await Promise.all([publicRoomTypes(dict), siteContent()]);
  const price = (amount: number | null) =>
    amount === null ? <Missing text={placeholder.toBeAdded} /> : formatRupees(amount);

  return (
    <PageTemplate title={rooms.title} intro={rooms.intro}>
      <PageSection id="types" heading={rooms.typesHeading}>
        <ul className="grid gap-4 md:grid-cols-3">
          {roomTypes.map((room) => (
            <li key={room.id}>
              <RoomCard room={room} tag={placeholder.tag}>
                {roomPhotos[room.id] ? (
                  <SitePhoto photo={roomPhotos[room.id]} className="h-48" />
                ) : (
                  <PlaceholderImage text={placeholder.photo} className="h-40" />
                )}
                <h3 className="mt-3 text-xl font-semibold text-leaf">{room.name}</h3>
                {room.description ? <p className="text-ink-soft">{room.description}</p> : null}
                <dl className="mt-3 border-t border-sand pt-3">
                  <div className="flex flex-wrap justify-between gap-x-4 py-1">
                    <dt className="font-semibold">{rooms.fromPerDay}</dt>
                    <dd>{price(room.fromPerDay)}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-4 py-1">
                    <dt className="font-semibold">{rooms.fromPerMonth}</dt>
                    <dd>{price(room.fromPerMonth)}</dd>
                  </div>
                </dl>
              </RoomCard>
            </li>
          ))}
        </ul>
        <p className="mt-4 max-w-2xl rounded-lg border-l-4 border-saffron bg-white px-4 py-3">
          {rooms.priceNote}
        </p>
      </PageSection>

      <PageSection id="included" heading={rooms.includedHeading}>
        <PlaceholderBlock tag={placeholder.tag}>
          <p>{rooms.includedPlaceholder}</p>
        </PlaceholderBlock>
      </PageSection>

      <PageSection id="facilities" heading={rooms.facilitiesHeading}>
        <ul className="grid gap-4 md:grid-cols-3">
          {rooms.facilities.map((facility) => (
            <li key={facility.title}>
              <PlaceholderBlock tag={placeholder.tag}>
                <PlaceholderImage text={placeholder.photo} className="h-32" />
                <h3 className="mt-3 text-xl font-semibold text-leaf">
                  {facility.title}
                </h3>
                <p className="text-ink-soft">{facility.placeholder}</p>
              </PlaceholderBlock>
            </li>
          ))}
        </ul>
      </PageSection>
    </PageTemplate>
  );
}

/** Placeholder room types keep the dashed "placeholder" frame; real ones get a plain card. */
function RoomCard({ room, tag, children }: { room: PublicRoomType; tag: string; children: ReactNode }) {
  if (room.placeholder) return <PlaceholderBlock tag={tag}>{children}</PlaceholderBlock>;
  return <div className="h-full rounded-xl border-2 border-sand bg-white p-4">{children}</div>;
}
