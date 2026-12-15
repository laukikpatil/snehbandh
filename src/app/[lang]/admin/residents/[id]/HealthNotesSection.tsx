import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";
import { telHref, visitorPhone } from "@/lib/contactLinks";
import { longDate, todayInIndia } from "@/lib/dates";
import type { StoredHealthNotes } from "@/lib/residents/healthNotesData";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";
const button =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark";

type Props = {
  text: Dictionary["admin"]["residents"]["health"];
  href: string;
  /** Undefined when the signed-in person may not see health notes. */
  notes: StoredHealthNotes | null | undefined;
};

/** A resident's health notes, shown only to care staff and super admins. */
export function HealthNotesSection({ text, href, notes }: Props) {
  if (notes === undefined) {
    return (
      <section aria-labelledby="health-heading" className="mt-8">
        <h2 id="health-heading" className="text-2xl font-bold text-leaf-dark">
          {text.heading}
        </h2>
        <p className="mt-2 text-ink-soft">{text.onlyCare}</p>
      </section>
    );
  }
  const rows = notes
    ? [
        { label: text.doctorName, value: notes.doctor_name },
        { label: text.doctorPhone, value: notes.doctor_phone },
        { label: text.medicines, value: notes.medicines },
        { label: text.allergies, value: notes.allergies },
        { label: text.careNeeds, value: notes.care_needs },
      ]
    : [];
  return (
    <section aria-labelledby="health-heading" className="mt-8">
      <h2 id="health-heading" className="text-2xl font-bold text-leaf-dark">
        {text.heading}
      </h2>
      {notes ? (
        <>
          {notes.doctor_phone ? (
            <a href={telHref(visitorPhone(notes.doctor_phone))} className={`${button} mt-3`}>
              {text.callDoctor.replace("{name}", notes.doctor_name ?? notes.doctor_phone)}
            </a>
          ) : null}
          <dl className="mt-3 divide-y-2 divide-sand rounded-xl border-2 border-sand bg-white">
            {rows.map((r) => (
              <div key={r.label} className="p-4">
                <dt className="font-semibold">{r.label}</dt>
                <dd className={`whitespace-pre-line break-words ${r.value ? "" : "text-ink-soft"}`}>
                  {r.value ?? text.notRecorded}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-ink-soft">
            {text.updated.replace("{date}", longDate(todayInIndia(new Date(notes.updated_at)))).replace("{by}", notes.updated_by)}
          </p>
        </>
      ) : (
        <p className="mt-2 font-semibold">{text.none}</p>
      )}
      <p className="mt-3">
        <Link href={href} className={link}>
          {notes ? text.change : text.add}
        </Link>
      </p>
    </section>
  );
}
