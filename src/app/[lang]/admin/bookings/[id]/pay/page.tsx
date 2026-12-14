import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getBooking } from "@/lib/bookings/bookingData";
import { stayDates } from "@/lib/bookings/stayText";
import { todayInIndia } from "@/lib/dates";
import { requireStaff } from "@/lib/staff/requireStaff";
import { PaymentForm } from "../../../payments/PaymentForm";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

// Waits inside the staff layout's "Loading…" while the booking is read.
export default async function RecordPaymentPage({ params }: PageProps<"/[lang]/admin/bookings/[id]/pay">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const booking = await getBooking(id);
  const text = dict.payments;

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="bookings">
      <p>
        <Link href={booking ? `/${lang}/admin/bookings/${booking.id}` : `/${lang}/admin/bookings`} className={link}>
          {booking ? text.back : dict.bookings.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{text.newHeading}</h1>
      {booking?.status === "cancelled" ? (
        <p className="mt-3 text-lg">{text.cancelledBooking}</p>
      ) : booking ? (
        <>
          <p className="mt-3 text-lg">
            {text.forBooking.replace("{name}", booking.guest_name).replace("{dates}", stayDates(dict.bookings, booking))}
          </p>
          <PaymentForm
            lang={lang}
            dict={dict}
            bookingId={booking.id}
            start={{ paidOn: todayInIndia(new Date()), payerName: booking.guest_name }}
          />
        </>
      ) : (
        <p className="mt-3 text-lg">{dict.bookings.notFound}</p>
      )}
    </StaffShell>
  );
}
