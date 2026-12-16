import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getBooking, listBeds } from "@/lib/bookings/bookingData";
import { formatRupees } from "@/lib/money";
import { listPaymentsForBooking } from "@/lib/payments/paymentData";
import { listLinksForBooking } from "@/lib/payments/paymentLinks";
import { razorpayEnabled } from "@/lib/payments/razorpay";
import { telHref, visitorPhone, whatsappHref } from "@/lib/contactLinks";
import { longDate, shortDate, todayInIndia } from "@/lib/dates";
import { requireStaff } from "@/lib/staff/requireStaff";
import { StageButton } from "../StageButton";
import { PaymentLinksSection } from "./PaymentLinksSection";

const bigButton = "inline-flex min-h-12 items-center justify-center rounded-lg px-6 text-lg font-semibold";
const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

// Waits inside the staff layout's "Loading…" while the booking is read.
export default async function BookingPage({ params }: PageProps<"/[lang]/admin/bookings/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const [booking, beds, payments, links] = await Promise.all([
    getBooking(id),
    listBeds(),
    listPaymentsForBooking(id),
    listLinksForBooking(id, new Date()),
  ]);
  const text = dict.bookings;

  const back = (
    <p>
      <Link href={`/${lang}/admin/bookings`} className={link}>
        {text.back}
      </Link>
    </p>
  );
  if (!booking) {
    return (
      <StaffShell lang={lang} dict={dict} staff={me} current="bookings">
        {back}
        <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{text.heading}</h1>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </StaffShell>
    );
  }
  const bed = beds.find((b) => b.id === booking.bed_id);
  const phone = booking.guest_phone;
  const details = [
    { label: text.fields.phone, value: phone ?? text.phoneRemoved },
    { label: text.fields.where, value: bed ? text.where.replace("{room}", bed.roomLabel).replace("{bed}", bed.label) : "–" },
    { label: text.fields.arrival, value: longDate(booking.arrival) },
    { label: text.fields.departure, value: booking.departure ? longDate(booking.departure) : text.noDeparture },
    { label: text.fields.length, value: text.stayLengths[booking.stay_length] },
    { label: text.fields.bookedBy, value: booking.created_by },
  ];
  const stage = (s: "checked_in" | "cancelled" | "checked_out", label: string, primary = false) => (
    <StageButton
      lang={lang}
      id={booking.id}
      stage={s}
      label={label}
      savingLabel={text.saving}
      results={text.results}
      primary={primary}
    />
  );

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="bookings">
      {back}
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{text.bookingHeading.replace("{name}", booking.guest_name)}</h1>
      <p className="mt-2 text-lg">
        <span className="font-semibold">{text.fields.status}:</span> {text.status[booking.status]}
      </p>
      {phone ? (
      <div className="mt-4 flex flex-wrap gap-3">
        <a href={telHref(visitorPhone(phone))} className={`${bigButton} bg-leaf text-white hover:bg-leaf-dark`}>
          {text.call.replace("{phone}", phone)}
        </a>
        <a
          href={whatsappHref(visitorPhone(phone))}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={text.whatsappLabel.replace("{name}", booking.guest_name)}
          className={`${bigButton} border-2 border-leaf bg-white text-leaf-dark hover:bg-sand`}
        >
          {text.whatsapp}
        </a>
      </div>
      ) : null}
      <dl className="mt-6 divide-y divide-sand rounded-xl border-2 border-sand bg-white">
        {details.map((item) => (
          <div key={item.label} className="grid gap-1 p-3 sm:grid-cols-3">
            <dt className="font-semibold">{item.label}</dt>
            <dd className="break-words sm:col-span-2">{item.value}</dd>
          </div>
        ))}
      </dl>
      {booking.enquiry_id ? (
        <p className="mt-3">
          <Link href={`/${lang}/admin/inbox/enquiries/${booking.enquiry_id}`} className={link}>
            {text.openEnquiry}
          </Link>
        </p>
      ) : null}

      <section aria-labelledby="next-heading" className="mt-8">
        <h2 id="next-heading" className="text-2xl font-bold text-leaf-dark">
          {text.whatNext}
        </h2>
        {booking.status === "reserved" ? (
          <div className="mt-3 flex flex-wrap gap-3">
            {booking.arrival <= todayInIndia(new Date()) ? (
              stage("checked_in", text.checkIn, true)
            ) : (
              <p className="w-full text-ink-soft">{text.checkInFrom.replace("{date}", longDate(booking.arrival))}</p>
            )}
            <Link href={`/${lang}/admin/bookings/${booking.id}/dates`} className={`${bigButton} border-2 border-leaf bg-white text-leaf-dark hover:bg-sand`}>
              {text.editDates.link}
            </Link>
            {stage("cancelled", text.cancel)}
          </div>
        ) : null}
        {booking.status === "checked_in" ? (
          <div className="mt-3">
            <p className="mb-3 text-ink-soft">{text.checkOutHint}</p>
            <div className="flex flex-wrap gap-3">
              {stage("checked_out", text.checkOut, true)}
              <Link href={`/${lang}/admin/bookings/${booking.id}/dates`} className={`${bigButton} border-2 border-leaf bg-white text-leaf-dark hover:bg-sand`}>
                {text.editDates.link}
              </Link>
            </div>
          </div>
        ) : null}
        {booking.status === "checked_out" || booking.status === "cancelled" ? (
          <p className="mt-3 text-lg">{text.finished}</p>
        ) : null}
      </section>

      <section aria-labelledby="resident-heading" className="mt-8">
        <h2 id="resident-heading" className="text-2xl font-bold text-leaf-dark">
          {text.residentHeading}
        </h2>
        {booking.resident_id ? (
          <p className="mt-2">
            <Link href={`/${lang}/admin/residents/${booking.resident_id}`} className={link}>
              {text.openResident}
            </Link>
          </p>
        ) : booking.status === "cancelled" ? null : (
          <>
            <p className="mt-2 text-ink-soft">{text.noResident}</p>
            <p>
              <Link href={`/${lang}/admin/residents/new?booking=${booking.id}`} className={link}>
                {text.addResident}
              </Link>
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="payments-heading" className="mt-8">
        <h2 id="payments-heading" className="text-2xl font-bold text-leaf-dark">
          {text.paymentsHeading}
        </h2>
        {payments.length === 0 ? (
          <p className="mt-3 text-lg">{text.noPayments}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {payments.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/${lang}/admin/payments/${p.id}`}
                  aria-label={dict.payments.openLabel.replace("{number}", p.receipt_number)}
                  className={link}
                >
                  {p.receipt_number}
                </Link>{" "}
                · {formatRupees(p.amount)} · {shortDate(p.issued_on)} · {dict.payments.methods[p.method]}
                {p.status === "cancelled" ? ` · ${dict.payments.status.cancelled}` : ""}
              </li>
            ))}
          </ul>
        )}
        {booking.status !== "cancelled" ? (
          <p className="mt-4">
            <Link
              href={`/${lang}/admin/bookings/${booking.id}/pay`}
              className="inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-leaf bg-white px-6 text-lg font-semibold text-leaf-dark hover:bg-sand"
            >
              {text.recordPayment}
            </Link>
          </p>
        ) : null}
      </section>
      <PaymentLinksSection lang={lang} dict={dict} booking={booking} links={links} enabled={razorpayEnabled()} />
    </StaffShell>
  );
}
