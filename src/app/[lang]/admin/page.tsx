import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getBooking, listBeds, listBookings, toStay } from "@/lib/bookings/bookingData";
import { summariseToday, type StayRow } from "@/lib/bookings/occupancy";
import { addDays, shortDate, todayInIndia } from "@/lib/dates";
import { newCounts } from "@/lib/inbox/inboxData";
import { bookingsWithLinksNeedingAttention } from "@/lib/payments/paymentLinks";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";

export default async function TodayPage({ params }: PageProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Today lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function Today({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const staff = await requireStaff(lang);
  const today = todayInIndia(new Date());
  // From 90 days back, so guests who were due to leave but have not checked out still show.
  const [counts, beds, bookings, attention] = await Promise.all([
    newCounts(),
    listBeds(),
    listBookings(addDays(today, -90), addDays(today, 1)),
    bookingsWithLinksNeedingAttention(),
  ]);
  const attentionBookings = (await Promise.all(attention.map((id) => getBooking(id)))).filter((b) => b !== null);
  const summary = summariseToday(beds, bookings.map(toStay), today);
  const where = new Map(beds.map((b) => [b.id, dict.bookings.where.replace("{room}", b.roomLabel).replace("{bed}", b.label)]));
  const text = dict.today;
  const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";
  return (
    <StaffShell lang={lang} dict={dict} staff={staff} current="today">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-xl">{text.greeting.replace("{name}", staff.name)}</p>
      <p className="mt-2 text-lg text-ink-soft">{text.intro}</p>
      {attentionBookings.length > 0 ? (
        <div role="alert" className="mt-6 rounded-xl border-4 border-saffron bg-white p-4">
          <p className="text-lg font-semibold">{text.linksNeedAttention}</p>
          <ul className="mt-2">
            {attentionBookings.map((b) => (
              <li key={b.id}>
                <Link href={`/${lang}/admin/bookings/${b.id}#links-heading`} className={link}>
                  {text.openBookingFor.replace("{name}", b.guest_name)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <section aria-labelledby="tonight-heading" className="mt-8 rounded-2xl border-2 border-leaf bg-white p-6">
        <h2 id="tonight-heading" className="text-2xl font-bold text-leaf-dark">
          {text.bedsHeading}
        </h2>
        <ul className="mt-3 space-y-1 text-lg">
          <li>{countText(text.stayingTonight, summary.stayingTonight)}</li>
          <li>{countText(text.freeTonight, summary.freeTonight)}</li>
        </ul>
        <StayList lang={lang} dict={dict} heading={text.arrivalsHeading} empty={text.noArrivals} stays={summary.arrivals} where={where} today={today} dueField="arrival" />
        <StayList lang={lang} dict={dict} heading={text.departuresHeading} empty={text.noDepartures} stays={summary.departures} where={where} today={today} dueField="departure" />
        <p className="mt-4 flex flex-wrap gap-x-6">
          <Link href={`/${lang}/admin/bookings`} className={link}>
            {text.openBookings}
          </Link>
          <Link href={`/${lang}/admin/calendar`} className={link}>
            {text.openCalendar}
          </Link>
        </p>
      </section>
      <section aria-labelledby="inbox-heading" className="mt-8 rounded-2xl border-2 border-leaf bg-white p-6">
        <h2 id="inbox-heading" className="text-2xl font-bold text-leaf-dark">
          {text.inboxHeading}
        </h2>
        <ul className="mt-3 space-y-1 text-lg">
          <li>{countText(text.newEnquiries, counts.enquiries)}</li>
          <li>{countText(text.newVisits, counts.visits)}</li>
          <li>{countText(text.newVolunteers, counts.volunteers)}</li>
        </ul>
        <Link href={`/${lang}/admin/inbox`} className={link}>
          {text.openInbox}
        </Link>
      </section>
      <ul className="mt-6 space-y-1">
        <li>
          <Link href={`/${lang}/admin/rooms`} className={link}>
            {text.manageRooms}
          </Link>
        </li>
      </ul>
      {canManageStaff(staff.role) ? (
        <ul className="space-y-1">
          <li>
            <Link href={`/${lang}/admin/staff`} className={link}>
              {text.manageStaff}
            </Link>
          </li>
          <li>
            <Link href={`/${lang}/admin/changes`} className={link}>
              {text.readChanges}
            </Link>
          </li>
        </ul>
      ) : null}
    </StaffShell>
  );
}

function countText(words: { zero: string; one: string; other: string }, count: number): string {
  if (count === 0) return words.zero;
  if (count === 1) return words.one;
  return words.other.replace("{count}", String(count));
}

function StayList({
  lang,
  dict,
  heading,
  empty,
  stays,
  where,
  today,
  dueField,
}: {
  lang: string;
  dict: Dictionary["admin"];
  heading: string;
  empty: string;
  stays: StayRow[];
  where: Map<string, string>;
  today: string;
  dueField: "arrival" | "departure";
}) {
  return (
    <>
      <h3 className="mt-5 text-xl font-bold">{heading}</h3>
      {stays.length === 0 ? (
        <p className="mt-1">{empty}</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {stays.map((stay) => {
            const due = stay[dueField];
            const late = due !== null && due < today;
            return (
              <li key={stay.id}>
                <Link
                  href={`/${lang}/admin/bookings/${stay.id}`}
                  className="inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4"
                >
                  {stay.guestName}
                </Link>{" "}
                · {where.get(stay.bedId) ?? ""}
                {late ? ` · ${dict.today.dueSince.replace("{date}", shortDate(due))}` : null}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
