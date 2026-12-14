import Link from "next/link";
import type { ReactNode } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { telHref, visitorPhone, whatsappHref } from "@/lib/contactLinks";
import { dateTimeInIndia } from "@/lib/dates";
import type { NoteRow } from "@/lib/inbox/inboxData";
import type { InboxKind } from "@/lib/inbox/statuses";
import { NoteForm } from "./NoteForm";

const bigButton =
  "inline-flex min-h-12 items-center justify-center rounded-lg px-6 text-lg font-semibold";

type Props = {
  lang: string;
  dict: Dictionary["admin"];
  kind: InboxKind;
  id: string;
  heading: string;
  name: string;
  phone: string;
  statusLabel: string;
  details: { label: string; value: string }[];
  actions: ReactNode;
  notes: NoteRow[];
};

/** One enquiry or visit request: call and WhatsApp buttons, details, status and notes. */
export function InboxItem({ lang, dict, kind, id, heading, name, phone, statusLabel, details, actions, notes }: Props) {
  const text = dict.inbox;
  const number = visitorPhone(phone);
  return (
    <>
      <p>
        <Link
          href={`/${lang}/admin/inbox`}
          className="inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4"
        >
          {text.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{heading}</h1>
      <p className="mt-2 text-lg">
        <span className="font-semibold">{text.fields.status}:</span> {statusLabel}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a href={telHref(number)} className={`${bigButton} bg-leaf text-white hover:bg-leaf-dark`}>
          {text.call.replace("{phone}", phone)}
        </a>
        <a
          href={whatsappHref(number)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={text.whatsappLabel.replace("{name}", name)}
          className={`${bigButton} border-2 border-leaf bg-white text-leaf-dark hover:bg-sand`}
        >
          {text.whatsapp}
        </a>
      </div>

      <section aria-labelledby="details-heading" className="mt-8">
        <h2 id="details-heading" className="text-2xl font-bold text-leaf-dark">
          {text.details}
        </h2>
        <dl className="mt-3 divide-y divide-sand rounded-xl border-2 border-sand bg-white">
          {details.map((item) => (
            <div key={item.label} className="grid gap-1 p-3 sm:grid-cols-3">
              <dt className="font-semibold">{item.label}</dt>
              <dd className="whitespace-pre-line break-words sm:col-span-2">{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="status-heading" className="mt-8">
        <h2 id="status-heading" className="text-2xl font-bold text-leaf-dark">
          {text.statusHeading}
        </h2>
        <div className="mt-3 flex flex-wrap items-start gap-3">{actions}</div>
      </section>

      <section aria-labelledby="notes-heading" className="mt-8 rounded-2xl bg-sand p-4 sm:p-6">
        <h2 id="notes-heading" className="text-2xl font-bold text-leaf-dark">
          {text.notesHeading}
        </h2>
        <p className="mt-1 text-ink-soft">{text.notesIntro}</p>
        {notes.length === 0 ? (
          <p className="mt-3">{text.noNotes}</p>
        ) : (
          <ol className="mt-3 space-y-3">
            {notes.map((note) => (
              <li key={note.id} className="rounded-xl bg-white p-3">
                <p className="whitespace-pre-line break-words">{note.body}</p>
                <p className="mt-1 text-ink-soft">
                  {text.noteBy.replace("{when}", dateTimeInIndia(note.created_at)).replace("{who}", note.written_by)}
                </p>
              </li>
            ))}
          </ol>
        )}
        <NoteForm lang={lang} kind={kind} id={id} dict={dict} />
      </section>
    </>
  );
}
