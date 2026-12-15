import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getHealthNotes } from "@/lib/residents/healthNotesData";
import { getResident } from "@/lib/residents/residentData";
import { canSeeHealthNotes } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/requireStaff";
import { saveHealthNotes } from "../../actions";
import { healthFormFields } from "../../fields";
import { RecordForm } from "../../RecordForm";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function HealthNotesPage({ params }: PageProps<"/[lang]/admin/residents/[id]/health">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} id={id} dict={dict.admin} />
    </Suspense>
  );
}

async function Screen({ lang, id, dict }: { lang: string; id: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.residents;
  const allowed = canSeeHealthNotes(me);
  const [found, notes] = await Promise.all([getResident(id), allowed ? getHealthNotes(id) : null]);
  const r = found?.resident;
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="residents">
      <p>
        <Link href={r ? `/${lang}/admin/residents/${r.id}` : `/${lang}/admin/residents`} className={link}>
          {r ? text.backToResident.replace("{name}", r.full_name) : text.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">
        {r ? text.health.editHeading.replace("{name}", r.full_name) : text.health.heading}
      </h1>
      {!r ? (
        <p className="mt-3 text-lg">{text.notFound}</p>
      ) : !allowed ? (
        <p className="mt-3 text-lg">{text.health.notAllowed}</p>
      ) : (
        <>
          <p className="mt-3">{text.health.intro}</p>
          <RecordForm
            dict={dict}
            action={saveHealthNotes.bind(null, lang, r.id)}
            fields={healthFormFields(text.health)}
            start={{
              doctorName: notes?.doctor_name ?? "",
              doctorPhone: notes?.doctor_phone ?? "",
              medicines: notes?.medicines ?? "",
              allergies: notes?.allergies ?? "",
              careNeeds: notes?.care_needs ?? "",
            }}
            saveLabel={text.health.save}
          />
        </>
      )}
    </StaffShell>
  );
}
