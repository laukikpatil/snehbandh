import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listBeds, listBookings, type Booking } from "@/lib/bookings/bookingData";
import { stayDates } from "@/lib/bookings/stayText";
import { addDays, todayInIndia } from "@/lib/dates";
import { requireStaff } from "@/lib/staff/requireStaff";

const button =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark";
const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function BookingsPage({ params }: PageProps<"/[lang]/admin/bookings">) {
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
  const today = todayInIndia(new Date());
  // From 90 days back, so guests due to leave today, or who stayed on past their
  // departure day without checking out, are still listed as staying.
  const [bookings, beds] = await Promise.all([listBookings(addDays(today, -90), addDays(today, 3650)), listBeds()]);
  const bedNames = new Map(beds.map((b) => [b.id, { room: b.roomLabel, bed: b.label }]));
  const staying = bookings.filter((b) => b.status === "checked_in");
  const coming = bookings.filter((b) => b.status === "reserved");
  const text = dict.bookings;
  const card = (b: Booking) => <BookingCard key={b.id} lang={lang} dict={dict} booking={b} where={bedNames.get(b.bed_id)} />;

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="bookings">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-lg">{text.intro}</p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Link href={`/${lang}/admin/bookings/new`} className={button}>
          {text.new}
        </Link>
        <Link href={`/${lang}/admin/calendar`} className={link}>
          {text.calendarLink}
        </Link>
      </div>
      <section aria-labelledby="staying-heading" className="mt-8">
        <h2 id="staying-heading" className="text-2xl font-bold text-leaf-dark">
          {text.stayingHeading}
        </h2>
        {staying.length === 0 ? <p className="mt-3">{text.noneStaying}</p> : null}
        <ul className="mt-3 grid gap-3 md:grid-cols-2">{staying.map(card)}</ul>
      </section>
      <section aria-labelledby="coming-heading" className="mt-10">
        <h2 id="coming-heading" className="text-2xl font-bold text-leaf-dark">
          {text.comingHeading}
        </h2>
        {coming.length === 0 ? <p className="mt-3">{text.noneComing}</p> : null}
        <ul className="mt-3 grid gap-3 md:grid-cols-2">{coming.map(card)}</ul>
      </section>
    </StaffShell>
  );
}

function BookingCard({
  lang,
  dict,
  booking,
  where,
}: {
  lang: string;
  dict: Dictionary["admin"];
  booking: Booking;
  where?: { room: string; bed: string };
}) {
  const text = dict.bookings;
  return (
    <li className="rounded-xl border-2 border-sand bg-white p-4">
      <p className="text-lg font-bold">{booking.guest_name}</p>
      {where ? <p>{text.where.replace("{room}", where.room).replace("{bed}", where.bed)}</p> : null}
      <p className="text-ink-soft">{stayDates(text, booking)}</p>
      <p className="font-semibold">{text.status[booking.status]}</p>
      <Link
        href={`/${lang}/admin/bookings/${booking.id}`}
        aria-label={text.openLabel.replace("{name}", booking.guest_name)}
        className={link}
      >
        {text.open}
      </Link>
    </li>
  );
}
