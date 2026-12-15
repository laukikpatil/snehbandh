import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getContact } from "@/lib/residents/residentData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { saveContact } from "../../../actions";
import { contactFormFields } from "../../../fields";
import { RecordForm } from "../../../RecordForm";
import { RemoveContactButton } from "../../../RemoveContactButton";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function ContactPage({ params }: PageProps<"/[lang]/admin/residents/[id]/contacts/[contactId]">) {
  const { lang, id, contactId } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} residentId={id} contactId={contactId} dict={dict.admin} />
    </Suspense>
  );
}

async function Screen({
  lang,
  residentId,
  contactId,
  dict,
}: {
  lang: string;
  residentId: string;
  contactId: string;
  dict: Dictionary["admin"];
}) {
  const me = await requireStaff(lang);
  const contact = await getContact(contactId);
  const text = dict.residents;
  const found = contact && contact.active && contact.resident_id === residentId ? contact : null;
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="residents">
      <p>
        <Link href={`/${lang}/admin/residents/${residentId}`} className={link}>
          {text.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{text.contactHeading}</h1>
      {found ? (
        <>
          <RecordForm
            dict={dict}
            action={saveContact.bind(null, lang, residentId, found.id)}
            fields={contactFormFields(text)}
            start={{ name: found.name, relationship: found.relationship, phone: found.phone }}
            saveLabel={text.saveContact}
          />
          <RemoveContactButton
            lang={lang}
            residentId={residentId}
            contactId={found.id}
            label={text.removeContact}
            pendingLabel={text.removing}
            results={text.results}
          />
        </>
      ) : (
        <p className="mt-3 text-lg">{text.notFound}</p>
      )}
    </StaffShell>
  );
}
