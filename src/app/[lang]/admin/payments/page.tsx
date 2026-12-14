import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listBookings } from "@/lib/bookings/bookingData";
import { addDays, shortDate, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { listRecentPayments } from "@/lib/payments/paymentData";
import { requireStaff } from "@/lib/staff/requireStaff";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function PaymentsPage({ params }: PageProps<"/[lang]/admin/payments">) {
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
  const [receipts, bookings] = await Promise.all([
    listRecentPayments(addDays(today, -90)),
    listBookings("2000-01-01", "2100-01-01", { all: true }),
  ]);
  const guests = new Map(bookings.map((b) => [b.id, b.guest_name]));
  const month = today.slice(0, 7);
  const thisMonth = receipts
    .filter((r) => r.status === "issued" && r.issued_on.startsWith(month))
    .reduce((sum, r) => sum + r.amount, 0);
  const text = dict.payments;

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="payments">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-lg">{text.intro}</p>
      <p className="mt-2">
        <Link href={`/${lang}/admin/bookings`} className={link}>
          {text.bookingsLink}
        </Link>
      </p>
      <div className="mt-4 rounded-xl border-2 border-leaf bg-white p-4">
        <p className="text-xl font-bold">{text.thisMonth.replace("{amount}", formatRupees(thisMonth))}</p>
        <p className="text-ink-soft">{text.thisMonthHint}</p>
      </div>
      {receipts.length === 0 ? (
        <p className="mt-6 text-lg">{text.none}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {receipts.map((r) => {
            const name = guests.get(r.booking_id) ?? r.payer_name;
            return (
              <li key={r.id} className="rounded-xl border-2 border-sand bg-white p-4">
                <p className="text-lg font-semibold">
                  {r.receipt_number} · {formatRupees(r.amount)}
                  {r.status === "cancelled" ? ` · ${text.status.cancelled}` : ""}
                </p>
                <p>{name}</p>
                <p className="text-ink-soft">
                  {text.row.replace("{date}", shortDate(r.issued_on)).replace("{method}", text.methods[r.method])}
                </p>
                <Link
                  href={`/${lang}/admin/payments/${r.id}`}
                  aria-label={text.openLabel.replace("{number}", r.receipt_number)}
                  className={link}
                >
                  {text.open}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </StaffShell>
  );
}
