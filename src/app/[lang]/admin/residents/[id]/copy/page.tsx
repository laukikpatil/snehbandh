import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listBeds } from "@/lib/bookings/bookingData";
import { stayDates } from "@/lib/bookings/stayText";
import { longDate, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { listPaymentsForBooking } from "@/lib/payments/paymentData";
import { getHealthNotes } from "@/lib/residents/healthNotesData";
import { getResident } from "@/lib/residents/residentData";
import { canManageStaff } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/requireStaff";
import { PrintButton } from "../../../payments/PrintButton";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";
const box = "mt-3 divide-y-2 divide-sand rounded-xl border-2 border-sand bg-white";

export default async function ResidentCopyPage({ params }: PageProps<"/[lang]/admin/residents/[id]/copy">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} id={id} dict={dict.admin} />
    </Suspense>
  );
}

function Rows({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className={box}>
      {rows.map((r) => (
        <div key={r.label} className="p-3">
          <dt className="font-semibold">{r.label}</dt>
          <dd className="whitespace-pre-line break-words">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

async function Screen({ lang, id, dict }: { lang: string; id: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.residents;
  const rights = text.rights;
  const allowed = canManageStaff(me.role);
  const found = allowed ? await getResident(id) : null;
  const back = (
    <p className="print:hidden">
      <Link href={found ? `/${lang}/admin/residents/${id}` : `/${lang}/admin/residents`} className={link}>
        {found ? text.backToResident.replace("{name}", found.resident.full_name) : text.back}
      </Link>
    </p>
  );
  if (!allowed || !found) {
    return (
      <StaffShell lang={lang} dict={dict} staff={me} current="residents">
        {back}
        <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{rights.heading}</h1>
        <p className="mt-3 text-lg">{allowed ? text.notFound : rights.onlySuperAdmins}</p>
      </StaffShell>
    );
  }
  const { resident, contacts, stays } = found;
  const [notes, beds, payments] = await Promise.all([
    getHealthNotes(id),
    listBeds(),
    Promise.all(stays.map((s) => listPaymentsForBooking(s.id))).then((lists) => lists.flat()),
  ]);
  const h = text.health;
  const none = h.notRecorded;
  const where = (bedId: string) => {
    const bed = beds.find((b) => b.id === bedId);
    return bed ? text.where.replace("{room}", bed.roomLabel).replace("{bed}", bed.label) : "–";
  };
  const p = dict.payments;

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="residents">
      {back}
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{rights.copyHeading.replace("{name}", resident.full_name)}</h1>
      <p className="mt-2">{rights.copyIntro.replace("{date}", longDate(todayInIndia(new Date())))}</p>
      <div className="mt-3 print:hidden">
        <PrintButton label={rights.print} />
      </div>

      <h2 className="mt-6 text-2xl font-bold text-leaf-dark">{text.detailsHeading}</h2>
      <Rows
        rows={[
          { label: text.fullName, value: resident.full_name },
          { label: text.fields.phone, value: resident.phone ?? text.noPhone },
          {
            label: text.fields.id,
            value:
              resident.id_type && resident.id_last4
                ? text.idShown.replace("{type}", text.idTypes[resident.id_type]).replace("{last4}", resident.id_last4)
                : text.noId,
          },
          {
            label: text.fields.consent,
            value: text.consentGiven
              .replace("{date}", longDate(resident.consent_given_on))
              .replace("{by}", resident.consent_recorded_by),
          },
          { label: rights.consentWords, value: resident.consent_text },
        ]}
      />

      <h2 className="mt-6 text-2xl font-bold text-leaf-dark">{text.contactsHeading}</h2>
      {contacts.length === 0 ? (
        <p className="mt-2">{none}</p>
      ) : (
        <Rows rows={contacts.map((c) => ({ label: `${c.name} (${c.relationship})`, value: c.phone }))} />
      )}

      <h2 className="mt-6 text-2xl font-bold text-leaf-dark">{h.heading}</h2>
      {notes ? (
        <Rows
          rows={[
            { label: h.doctorName, value: notes.doctor_name ?? none },
            { label: h.doctorPhone, value: notes.doctor_phone ?? none },
            { label: h.medicines, value: notes.medicines ?? none },
            { label: h.allergies, value: notes.allergies ?? none },
            { label: h.careNeeds, value: notes.care_needs ?? none },
          ]}
        />
      ) : (
        <p className="mt-2">{h.none}</p>
      )}

      <h2 className="mt-6 text-2xl font-bold text-leaf-dark">{text.staysHeading}</h2>
      {stays.length === 0 ? (
        <p className="mt-2">{text.noStays}</p>
      ) : (
        <Rows
          rows={stays.map((s) => ({
            label: stayDates(dict.bookings, s),
            value: `${where(s.bed_id)} · ${dict.bookings.status[s.status]}`,
          }))}
        />
      )}

      <h2 className="mt-6 text-2xl font-bold text-leaf-dark">{rights.paymentsHeading}</h2>
      {payments.length === 0 ? (
        <p className="mt-2">{rights.noPayments}</p>
      ) : (
        <ul className={box}>
          {payments.map((pay) => (
            <li key={pay.id} className="p-3">
              {(pay.status === "cancelled" ? rights.paymentCancelled : rights.payment)
                .replace("{date}", longDate(pay.paid_on))
                .replace("{amount}", formatRupees(pay.amount))
                .replace("{method}", p.methods[pay.method])
                .replace("{number}", pay.receipt_number)}
            </li>
          ))}
        </ul>
      )}
    </StaffShell>
  );
}
