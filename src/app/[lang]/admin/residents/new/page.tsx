import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getBooking } from "@/lib/bookings/bookingData";
import { stayDates } from "@/lib/bookings/stayText";
import { todayInIndia } from "@/lib/dates";
import { requireStaff } from "@/lib/staff/requireStaff";
import { saveNewResident } from "../actions";
import { residentDetailFields } from "../fields";
import { RecordForm } from "../RecordForm";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function NewResidentPage({ params, searchParams }: PageProps<"/[lang]/admin/residents/new">) {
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
  const query = await searchParams;
  const bookingId = typeof query.booking === "string" ? query.booking : "";
  const booking = await getBooking(bookingId);
  const text = dict.residents;
  const today = todayInIndia(new Date());

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="residents">
      <p>
        <Link href={booking ? `/${lang}/admin/bookings/${booking.id}` : `/${lang}/admin/bookings`} className={link}>
          {dict.bookings.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{text.newHeading}</h1>
      {!booking ? (
        <p className="mt-3 text-lg">{dict.bookings.notFound}</p>
      ) : booking.resident_id ? (
        <>
          <p className="mt-3 text-lg">{text.alreadyResident}</p>
          <Link href={`/${lang}/admin/residents/${booking.resident_id}`} className={link}>
            {text.openResident}
          </Link>
        </>
      ) : (
        <>
          <p className="mt-3 text-lg">
            {text.fromBooking.replace("{name}", booking.guest_name).replace("{dates}", stayDates(dict.bookings, booking))}
          </p>
          <RecordForm
            dict={dict}
            action={saveNewResident.bind(null, lang, booking.id)}
            fields={[
              ...residentDetailFields(text),
              { name: "consent", label: text.consentLabel, kind: "consent" },
              { name: "consentDate", label: text.consentDate, kind: "date", max: today },
            ]}
            start={{ fullName: booking.guest_name, phone: booking.guest_phone ?? "", consentDate: today }}
            saveLabel={text.save}
            consent={{ heading: text.consentHeading, intro: text.consentIntro, text: text.consentText, draftNote: text.consentDraft }}
          />
        </>
      )}
    </StaffShell>
  );
}
