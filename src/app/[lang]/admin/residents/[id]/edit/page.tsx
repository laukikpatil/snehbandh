import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getResident } from "@/lib/residents/residentData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { saveResidentDetails } from "../../actions";
import { residentDetailFields } from "../../fields";
import { RecordForm } from "../../RecordForm";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function EditResidentPage({ params }: PageProps<"/[lang]/admin/residents/[id]/edit">) {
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
  const found = await getResident(id);
  const text = dict.residents;
  const r = found?.resident;
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="residents">
      <p>
        <Link href={r ? `/${lang}/admin/residents/${r.id}` : `/${lang}/admin/residents`} className={link}>
          {r ? text.backToResident.replace("{name}", r.full_name) : text.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{text.editHeading}</h1>
      {r ? (
        <RecordForm
          dict={dict}
          action={saveResidentDetails.bind(null, lang, r.id)}
          fields={residentDetailFields(text)}
          start={{ fullName: r.full_name, phone: r.phone ?? "", idType: r.id_type ?? "", idLast4: r.id_last4 ?? "" }}
          saveLabel={text.saveChanges}
        />
      ) : (
        <p className="mt-3 text-lg">{text.notFound}</p>
      )}
    </StaffShell>
  );
}
