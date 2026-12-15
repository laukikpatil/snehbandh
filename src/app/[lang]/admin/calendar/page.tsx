import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listBeds, listBookings, toStay } from "@/lib/bookings/bookingData";
import { buildCalendar, calendarDays, type CalendarCell } from "@/lib/bookings/occupancy";
import { addDays, isIsoDate, longDate, shortDate, todayInIndia } from "@/lib/dates";
import { requireStaff } from "@/lib/staff/requireStaff";

const DAYS = 14;
const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function CalendarPage({ params, searchParams }: PageProps<"/[lang]/admin/calendar">) {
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
  const today = todayInIndia(new Date());
  const asked = (await searchParams).from;
  const from = typeof asked === "string" && isIsoDate(asked) ? asked : today;
  const days = calendarDays(from, DAYS);
  const to = addDays(from, DAYS);
  const [beds, bookings] = await Promise.all([listBeds(), listBookings(from, to)]);
  const rows = buildCalendar(beds, bookings.map(toStay), days);
  const text = dict.calendar;
  const href = (day: string) => `/${lang}/admin/calendar?from=${day}`;

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="calendar">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-lg">{text.intro}</p>
      <nav aria-label={text.heading} className="mt-4 flex flex-wrap gap-x-6">
        <Link href={href(addDays(from, -DAYS))} className={link}>
          {text.earlier}
        </Link>
        {from !== today ? (
          <Link href={href(today)} className={link}>
            {text.today}
          </Link>
        ) : null}
        <Link href={href(to)} className={link}>
          {text.later}
        </Link>
      </nav>
      {rows.length === 0 ? (
        <p className="mt-6 text-lg">{text.noBeds}</p>
      ) : (
        <>
          <p className="mt-4 text-ink-soft md:hidden">{text.scrollHint}</p>
          <ul className="mt-2 flex flex-wrap gap-x-6 text-ink-soft">
            <li>{text.reservedHint}</li>
            <li>{text.closedHint}</li>
          </ul>
          {/* The table scrolls sideways on a phone; the bed column stays in view.
              "relative" keeps hidden screen-reader labels inside this box, so the
              page itself never becomes wider than the phone. */}
          <div className="relative mt-3 overflow-x-auto rounded-xl border-2 border-sand bg-white" tabIndex={0} role="region" aria-label={text.heading}>
            <table className="border-collapse text-base">
              <caption className="sr-only">
                {text.caption.replace("{from}", longDate(from)).replace("{to}", longDate(addDays(to, -1)))}
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 z-10 bg-white p-2 text-left">
                    {text.bed}
                  </th>
                  {days.map((day) => (
                    <th
                      key={day}
                      scope="col"
                      className={`min-w-24 p-2 text-left font-semibold ${day === today ? "bg-sand" : ""}`}
                    >
                      {shortDate(day)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.bed.id} className="border-t border-sand">
                    <th scope="row" className="sticky left-0 z-10 whitespace-nowrap bg-white p-2 text-left">
                      {text.bedLabel.replace("{room}", row.bed.roomLabel).replace("{bed}", row.bed.label)}
                    </th>
                    {row.cells.map((cell, i) => (
                      <td key={days[i]} className="p-1">
                        <Cell lang={lang} dict={dict} cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </StaffShell>
  );
}

function Cell({ lang, dict, cell }: { lang: string; dict: Dictionary["admin"]; cell: CalendarCell }) {
  const text = dict.calendar;
  if (cell.kind === "free") return <span className="block px-1 text-ink-soft">{text.free}</span>;
  if (cell.kind === "closed") return <span className="block rounded bg-sand px-1 text-ink-soft">{text.closed}</span>;
  const look = cell.status === "checked_in" ? "bg-leaf text-white" : "bg-cream text-leaf-dark border-2 border-leaf";
  const firstName = cell.guestName.split(" ")[0];
  return (
    <Link
      href={`/${lang}/admin/bookings/${cell.bookingId}`}
      className={`flex min-h-12 items-center rounded px-1 font-semibold underline-offset-4 hover:underline ${look}`}
    >
      {cell.starts ? (
        firstName
      ) : (
        <>
          <span aria-hidden="true">…</span>
          <span className="sr-only">{firstName}</span>
        </>
      )}
    </Link>
  );
}
