import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getBooking, listBeds } from "@/lib/bookings/bookingData";
import { longDate } from "@/lib/dates";
import { requireStaff } from "@/lib/staff/requireStaff";
import { DatesForm } from "./DatesForm";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

// Waits inside the staff layout's "Loading…" while the booking is read.
export default async function BookingDatesPage({ params }: PageProps<"/[lang]/admin/bookings/[id]/dates">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const [booking, beds] = await Promise.all([getBooking(id), listBeds()]);
  const text = dict.bookings;
  const edit = text.editDates;

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="bookings">
      <p>
        <Link href={booking ? `/${lang}/admin/bookings/${booking.id}` : `/${lang}/admin/bookings`} className={link}>
          {text.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{edit.heading}</h1>
      {!booking ? (
        <p className="mt-3 text-lg">{text.notFound}</p>
      ) : booking.status !== "reserved" && booking.status !== "checked_in" ? (
        <p className="mt-3 text-lg">{edit.finished}</p>
      ) : (
        <>
          <p className="mt-2 text-lg">
            {edit.forGuest.replace("{name}", booking.guest_name).replace("{where}", whereText(beds, booking.bed_id, text.where))}
          </p>
          {booking.status === "checked_in" ? (
            <p className="mt-2 text-ink-soft">{edit.stayingNote.replace("{name}", booking.guest_name)}</p>
          ) : null}
          <DatesForm
            lang={lang}
            dict={dict}
            id={booking.id}
            staying={booking.status === "checked_in"}
            arrivalText={edit.arrivalFixed.replace("{date}", longDate(booking.arrival))}
            start={{ stayLength: booking.stay_length, arrival: booking.arrival, departure: booking.departure ?? "" }}
          />
        </>
      )}
    </StaffShell>
  );
}

function whereText(beds: { id: string; label: string; roomLabel: string }[], bedId: string, template: string) {
  const bed = beds.find((b) => b.id === bedId);
  return bed ? template.replace("{room}", bed.roomLabel).replace("{bed}", bed.label) : "–";
}
