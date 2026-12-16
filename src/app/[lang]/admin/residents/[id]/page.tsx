import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listBeds } from "@/lib/bookings/bookingData";
import { stayDates } from "@/lib/bookings/stayText";
import { telHref, visitorPhone } from "@/lib/contactLinks";
import { longDate } from "@/lib/dates";
import { getHealthNotes } from "@/lib/residents/healthNotesData";
import { getResident } from "@/lib/residents/residentData";
import { canManageStaff, canSeeHealthNotes } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/requireStaff";
import { HealthNotesSection } from "./HealthNotesSection";
import { RemovedNote, RightsSection } from "./RightsSection";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";
const button =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark";

export default async function ResidentPage({ params, searchParams }: PageProps<"/[lang]/admin/residents/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} id={id} dict={dict.admin} searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({
  lang,
  id,
  dict,
  searchParams,
}: {
  lang: string;
  id: string;
  dict: Dictionary["admin"];
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireStaff(lang);
  const careView = canSeeHealthNotes(me);
  const [found, beds, query, notes] = await Promise.all([
    getResident(id),
    listBeds(),
    searchParams,
    careView ? getHealthNotes(id) : undefined,
  ]);
  const text = dict.residents;
  const back = (
    <p>
      <Link href={`/${lang}/admin/residents`} className={link}>
        {text.back}
      </Link>
    </p>
  );
  if (!found) {
    return (
      <StaffShell lang={lang} dict={dict} staff={me} current="residents">
        {back}
        <p className="mt-3 text-lg">{text.notFound}</p>
      </StaffShell>
    );
  }
  const { resident, contacts, stays } = found;
  // Once the details are removed nothing can be added back (the database
  // refuses it too), so the change and add links are not shown.
  const removed = resident.details_removed_on !== null;
  const where = (bedId: string) => {
    const bed = beds.find((b) => b.id === bedId);
    return bed ? text.where.replace("{room}", bed.roomLabel).replace("{bed}", bed.label) : "–";
  };
  const details = [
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
  ];

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="residents">
      {back}
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{resident.full_name}</h1>
      <RemovedNote text={text.rights} resident={resident} />
      {query.saved ? (
        <p role="status" className="mt-3 rounded-xl border-2 border-leaf bg-white p-4 font-semibold">
          {text.saved}
        </p>
      ) : null}

      <section aria-labelledby="contacts-heading" className="mt-6">
        <h2 id="contacts-heading" className="text-2xl font-bold text-leaf-dark">
          {text.contactsHeading}
        </h2>
        {contacts.length === 0 ? <p className="mt-2 font-semibold">{text.noContacts}</p> : null}
        <ul className="mt-3 space-y-3">
          {contacts.map((c) => (
            <li key={c.id} className="rounded-xl border-2 border-sand bg-white p-4">
              <a href={telHref(visitorPhone(c.phone))} className={button}>
                {text.call.replace("{name}", c.name).replace("{relationship}", c.relationship)}
              </a>
              <p className="mt-2">{c.phone}</p>
              {removed ? null : (
                <Link href={`/${lang}/admin/residents/${resident.id}/contacts/${c.id}`} className={link}>
                  {text.changeContact.replace("{name}", c.name)}
                </Link>
              )}
            </li>
          ))}
        </ul>
        {removed ? null : (
          <p className="mt-3">
            <Link href={`/${lang}/admin/residents/${resident.id}/contacts/new`} className={link}>
              {text.addContact}
            </Link>
          </p>
        )}
      </section>

      {removed ? null : (
        <HealthNotesSection
          text={text.health}
          href={`/${lang}/admin/residents/${resident.id}/health`}
          notes={careView ? notes : undefined}
        />
      )}

      <section aria-labelledby="details-heading" className="mt-8">
        <h2 id="details-heading" className="text-2xl font-bold text-leaf-dark">
          {text.detailsHeading}
        </h2>
        <dl className="mt-3 divide-y-2 divide-sand rounded-xl border-2 border-sand bg-white">
          {details.map((d) => (
            <div key={d.label} className="p-4">
              <dt className="font-semibold">{d.label}</dt>
              <dd className="break-words">{d.value}</dd>
            </div>
          ))}
        </dl>
        {removed ? null : (
          <p className="mt-3">
            <Link href={`/${lang}/admin/residents/${resident.id}/edit`} className={link}>
              {text.changeDetails}
            </Link>
          </p>
        )}
      </section>

      <section aria-labelledby="stays-heading" className="mt-8">
        <h2 id="stays-heading" className="text-2xl font-bold text-leaf-dark">
          {text.staysHeading}
        </h2>
        {stays.length === 0 ? <p className="mt-2 text-ink-soft">{text.noStays}</p> : null}
        <ul className="mt-3 space-y-3">
          {stays.map((s) => (
            <li key={s.id} className="rounded-xl border-2 border-sand bg-white p-4">
              <Link href={`/${lang}/admin/bookings/${s.id}`} className={link}>
                {text.openStay.replace("{dates}", stayDates(dict.bookings, s))}
              </Link>
              <p className="text-ink-soft">
                {where(s.bed_id)} · {dict.bookings.status[s.status]}
              </p>
            </li>
          ))}
        </ul>
      </section>
      {canManageStaff(me.role) ? (
        <RightsSection text={text.rights} base={`/${lang}/admin/residents/${resident.id}`} resident={resident} />
      ) : null}
    </StaffShell>
  );
}
