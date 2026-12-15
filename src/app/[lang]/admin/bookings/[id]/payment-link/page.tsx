import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getBooking } from "@/lib/bookings/bookingData";
import { stayDates } from "@/lib/bookings/stayText";
import { razorpayEnabled } from "@/lib/payments/razorpay";
import { requireStaff } from "@/lib/staff/requireStaff";
import { PaymentLinkForm } from "../../../payments/PaymentLinkForm";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

// Waits inside the staff layout's "Loading…" while the booking is read.
export default async function PaymentLinkPage({ params }: PageProps<"/[lang]/admin/bookings/[id]/payment-link">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const booking = await getBooking(id);
  const text = dict.paymentLinks;

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="bookings">
      <p>
        <Link href={booking ? `/${lang}/admin/bookings/${booking.id}` : `/${lang}/admin/bookings`} className={link}>
          {booking ? text.back : dict.bookings.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{text.newHeading}</h1>
      {!booking ? (
        <p className="mt-3 text-lg">{dict.bookings.notFound}</p>
      ) : !razorpayEnabled() ? (
        <p className="mt-3 text-lg">{text.off}</p>
      ) : booking.status === "cancelled" ? (
        <p className="mt-3 text-lg">{text.cancelledBooking}</p>
      ) : (
        <>
          <p className="mt-3 text-lg">
            {text.forBooking.replace("{name}", booking.guest_name).replace("{dates}", stayDates(dict.bookings, booking))}
          </p>
          <p className="mt-2 text-ink-soft">{text.intro}</p>
          <PaymentLinkForm lang={lang} dict={dict} bookingId={booking.id} />
        </>
      )}
    </StaffShell>
  );
}
