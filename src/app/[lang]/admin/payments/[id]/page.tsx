import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getBooking, listBeds } from "@/lib/bookings/bookingData";
import { plainDate } from "@/lib/dates";
import { getPayment } from "@/lib/payments/paymentData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { CancelReceiptForm } from "../CancelReceiptForm";
import { PrintButton } from "../PrintButton";
import { ReceiptCard } from "../ReceiptCard";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

// Waits inside the staff layout's "Loading…" while the receipt is read.
export default async function ReceiptPage({ params }: PageProps<"/[lang]/admin/payments/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const admin = dict.admin;
  const me = await requireStaff(lang);
  const receipt = await getPayment(id);
  const text = admin.payments;

  const back = (
    <p className="print:hidden">
      <Link href={`/${lang}/admin/payments`} className={link}>
        {text.backToPayments}
      </Link>
    </p>
  );
  if (!receipt) {
    return (
      <StaffShell lang={lang} dict={admin} staff={me} current="payments">
        {back}
        <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{admin.receipt.title}</h1>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </StaffShell>
    );
  }
  const [booking, beds] = await Promise.all([getBooking(receipt.booking_id), listBeds()]);
  const bed = booking ? beds.find((b) => b.id === booking.bed_id) : undefined;
  const dates = booking
    ? booking.departure
      ? admin.receipt.dates.replace("{arrival}", plainDate(booking.arrival)).replace("{departure}", plainDate(booking.departure))
      : admin.receipt.openEnded.replace("{arrival}", plainDate(booking.arrival))
    : "";
  const stay = bed
    ? admin.receipt.stay.replace("{room}", bed.roomLabel).replace("{bed}", bed.label).replace("{dates}", dates)
    : admin.receipt.stayNoBed.replace("{dates}", dates);
  const cancelled = receipt.status === "cancelled";

  return (
    <StaffShell lang={lang} dict={admin} staff={me} current="payments">
      {back}
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark print:hidden">
        {admin.receipt.title} {receipt.receipt_number}
      </h1>
      {cancelled ? (
        <p className="mt-3 rounded-xl border-4 border-saffron bg-white p-3 text-lg font-semibold print:hidden">
          {text.cancelledNotice.replace("{reason}", receipt.cancel_reason ?? "")}
        </p>
      ) : null}
      <div className="mt-4 space-y-2 print:hidden">
        <PrintButton label={text.print} />
        <p className="text-ink-soft">{text.printHint}</p>
      </div>
      <ReceiptCard dict={dict} receipt={receipt} guestName={booking?.guest_name ?? null} stay={stay} />
      <div className="mt-4 space-y-1 print:hidden">
        <p className="text-ink-soft">{text.issuedBy.replace("{email}", receipt.created_by)}</p>
        {booking ? (
          <p className="flex flex-wrap gap-x-6">
            <Link href={`/${lang}/admin/bookings/${booking.id}`} className={link}>
              {text.openBooking}
            </Link>
            {cancelled ? (
              <Link href={`/${lang}/admin/bookings/${booking.id}/pay`} className={link}>
                {text.recordAgain}
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>
      {!cancelled && me.role === "super_admin" ? (
        <section aria-labelledby="cancel-heading" className="mt-8 print:hidden">
          <h2 id="cancel-heading" className="text-2xl font-bold text-leaf-dark">
            {text.cancelHeading}
          </h2>
          <p className="mt-2 text-lg">{text.cancelHint}</p>
          <CancelReceiptForm lang={lang} id={receipt.id} dict={admin} />
        </section>
      ) : null}
    </StaffShell>
  );
}
