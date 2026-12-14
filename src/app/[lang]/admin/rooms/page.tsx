import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { formatRupees } from "@/lib/money";
import { listRooms, listRoomTypes, type StaffRoom, type StaffRoomType } from "@/lib/rooms/roomData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";
import { RoomStatusButton } from "./RoomStatusButton";

const linkButton =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark";
const editLink = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function RoomsAdminPage({ params, searchParams }: PageProps<"/[lang]/admin/rooms">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <RoomsScreen lang={lang} dict={dict.admin} searchParams={searchParams} />
    </Suspense>
  );
}

async function RoomsScreen({
  lang,
  dict,
  searchParams,
}: {
  lang: string;
  dict: Dictionary["admin"];
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireStaff(lang);
  const [types, rooms, query] = await Promise.all([listRoomTypes(), listRooms(), searchParams]);
  const text = dict.rooms;
  const canEdit = canManageStaff(me.role);
  const typeNames = Object.fromEntries(types.map((type) => [type.id, type.name]));

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="rooms">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-lg">{text.intro}</p>
      {query.saved ? (
        <p role="status" className="mt-4 rounded-xl border-2 border-leaf bg-white p-4 font-semibold">
          {text.typeForm.saved}
        </p>
      ) : null}

      <section aria-labelledby="types-heading" className="mt-8">
        <h2 id="types-heading" className="text-2xl font-bold text-leaf-dark">
          {text.typesHeading}
        </h2>
        <p className="mt-1 text-ink-soft">{text.typesIntro}</p>
        {types.length === 0 ? <p className="mt-4">{text.noTypes}</p> : null}
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {types.map((type) => (
            <TypeCard key={type.id} lang={lang} dict={dict} type={type} canEdit={canEdit} />
          ))}
        </ul>
        {canEdit ? (
          <p className="mt-4">
            <Link href={`/${lang}/admin/rooms/types/new`} className={linkButton}>
              {text.addType}
            </Link>
          </p>
        ) : null}
      </section>

      <section aria-labelledby="rooms-heading" className="mt-10">
        <h2 id="rooms-heading" className="text-2xl font-bold text-leaf-dark">
          {text.roomsHeading}
        </h2>
        {rooms.length === 0 ? <p className="mt-4">{types.length === 0 ? text.noRoomsNeedType : text.noRooms}</p> : null}
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {rooms.map((room) => (
            <RoomCard
              key={room.id}
              lang={lang}
              dict={dict}
              room={room}
              typeName={typeNames[room.roomTypeId] ?? ""}
              canEdit={canEdit}
            />
          ))}
        </ul>
        {canEdit && types.length > 0 ? (
          <p className="mt-4">
            <Link href={`/${lang}/admin/rooms/new`} className={linkButton}>
              {text.addRoom}
            </Link>
          </p>
        ) : null}
      </section>
    </StaffShell>
  );
}

function TypeCard({
  lang,
  dict,
  type,
  canEdit,
}: {
  lang: string;
  dict: Dictionary["admin"];
  type: StaffRoomType;
  canEdit: boolean;
}) {
  const text = dict.rooms;
  const price = (amount: number | null) => (amount === null ? text.notSet : formatRupees(amount));
  return (
    <li className="rounded-xl border-2 border-sand bg-white p-4">
      <h3 className="text-xl font-bold">{type.name}</h3>
      {type.active ? null : <p className="font-semibold text-ink-soft">{text.hidden}</p>}
      {type.description ? <p className="mt-1 text-ink-soft">{type.description}</p> : null}
      <dl className="mt-2">
        <div className="flex flex-wrap justify-between gap-x-4">
          <dt className="font-semibold">{text.perDay}</dt>
          <dd>{price(type.fromPerDay)}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-4">
          <dt className="font-semibold">{text.perMonth}</dt>
          <dd>{price(type.fromPerMonth)}</dd>
        </div>
      </dl>
      {canEdit ? (
        <Link
          href={`/${lang}/admin/rooms/types/${type.id}`}
          aria-label={text.editLabel.replace("{name}", type.name)}
          className={editLink}
        >
          {text.edit}
        </Link>
      ) : null}
    </li>
  );
}

function RoomCard({
  lang,
  dict,
  room,
  typeName,
  canEdit,
}: {
  lang: string;
  dict: Dictionary["admin"];
  room: StaffRoom;
  typeName: string;
  canEdit: boolean;
}) {
  const text = dict.rooms;
  const title = text.roomTitle.replace("{label}", room.label);
  const beds = room.bedCount === 1 ? text.bedCount.one : text.bedCount.other.replace("{count}", String(room.bedCount));
  const activeBeds = room.beds.filter((bed) => bed.active).map((bed) => bed.label);
  const toMaintenance = room.status === "available";
  return (
    <li className="rounded-xl border-2 border-sand bg-white p-4">
      <h3 className="text-xl font-bold">{title}</h3>
      <p>
        {typeName} · {beds}
      </p>
      {activeBeds.length > 0 ? <p className="text-ink-soft">{text.bedsList.replace("{beds}", activeBeds.join(", "))}</p> : null}
      {room.active ? (
        <p className="mt-1 font-semibold">
          <span
            aria-hidden="true"
            className={`mr-2 inline-block h-3 w-3 rounded-full ${toMaintenance ? "bg-leaf" : "bg-saffron"}`}
          />
          {text.status[room.status]}
        </p>
      ) : (
        <p className="mt-1 font-semibold text-ink-soft">{text.notInUse}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {room.active ? (
          <RoomStatusButton
            lang={lang}
            id={room.id}
            to={toMaintenance ? "maintenance" : "available"}
            label={toMaintenance ? text.markMaintenance : text.markAvailable}
            savingLabel={text.saving}
            results={text.results}
          />
        ) : null}
        {canEdit ? (
          <Link
            href={`/${lang}/admin/rooms/${room.id}`}
            aria-label={text.editLabel.replace("{name}", title)}
            className={editLink}
          >
            {text.edit}
          </Link>
        ) : null}
      </div>
    </li>
  );
}
