import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { describeChange } from "@/lib/staff/changeLog";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";
import { listBookings } from "@/lib/bookings/bookingData";
import { listResidents } from "@/lib/residents/residentData";
import { listRecentPayments } from "@/lib/payments/paymentData";
import { listFaq, listPhotos, listTeam, listTextIds } from "@/lib/content/contentData";
import { listEnquiries, listVisits } from "@/lib/inbox/inboxData";
import { listRooms, listRoomTypes } from "@/lib/rooms/roomData";
import { listChanges, listStaff } from "@/lib/staff/staffData";

export default async function ChangesPage({ params }: PageProps<"/[lang]/admin/changes">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <ChangesScreen lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function ChangesScreen({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.changes;
  if (!canManageStaff(me.role)) {
    return (
      <StaffShell lang={lang} dict={dict} staff={me} current="changes">
        <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
        <p className="mt-3 text-lg">{text.onlySuperAdmins}</p>
      </StaffShell>
    );
  }
  const [rows, staff, types, rooms, enquiries, visits, bookings, payments, texts, faq, team, photos, residents] = await Promise.all([
    listChanges(),
    listStaff(),
    listRoomTypes(),
    listRooms(),
    listEnquiries(false),
    listVisits(false),
    listBookings("2000-01-01", "2100-01-01", { all: true }),
    listRecentPayments("2000-01-01"),
    listTextIds(),
    listFaq(),
    listTeam(),
    listPhotos(),
    listResidents(),
  ]);
  const textLabels: Record<string, string> = text.values.key;
  const roomName = (label: string) => text.roomName.replace("{label}", label);
  const typeNames = Object.fromEntries(types.map((t) => [t.id, t.name]));
  const roomNames = Object.fromEntries(rooms.map((r) => [r.id, roomName(r.label)]));
  const bedNames = rooms.flatMap((r) =>
    r.beds.map((b) => [b.id, text.bedName.replace("{room}", r.label).replace("{label}", b.label)]),
  );
  const names = {
    ...Object.fromEntries(staff.map((s) => [s.id, s.name])),
    ...Object.fromEntries(residents.map((r) => [r.id, r.fullName])),
    ...typeNames,
    ...roomNames,
    ...Object.fromEntries(bedNames),
    ...Object.fromEntries([...enquiries, ...visits].map((item) => [item.id, item.name])),
    ...Object.fromEntries(bookings.map((b) => [b.id, b.guest_name])),
    ...Object.fromEntries(payments.map((p) => [p.id, p.receipt_number])),
    ...Object.fromEntries(texts.map((t) => [t.id, textLabels[t.key] ?? t.key])),
    ...Object.fromEntries(faq.map((q) => [q.id, q.question])),
    ...Object.fromEntries(team.map((m) => [m.id, m.name])),
    ...Object.fromEntries(photos.map((p) => [p.id, p.alt_text])),
  };
  const bookingNames = Object.fromEntries(bookings.map((b) => [b.id, b.guest_name]));
  const wording = {
    ...text,
    empty: text.emptyValue,
    values: { ...text.values, room_type_id: typeNames, room_id: roomNames, bed_id: Object.fromEntries(bedNames), booking_id: bookingNames },
  };
  const entries = rows.map((row) => describeChange(row, wording, names));

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="changes">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-lg">{text.intro}</p>
      {entries.length === 0 ? (
        <p className="mt-6">{text.empty}</p>
      ) : (
        <ol className="mt-6 space-y-4">
          {entries.map((entry) => (
            <li key={entry.id} className="rounded-xl border-2 border-sand bg-white p-4">
              <p className="font-bold">{entry.summary}</p>
              {entry.lines.length > 0 ? (
                <ul className="mt-1">
                  {entry.lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-2 text-ink-soft">
                {entry.when} · {text.by} <span className="break-all">{entry.who}</span>
              </p>
            </li>
          ))}
        </ol>
      )}
    </StaffShell>
  );
}
