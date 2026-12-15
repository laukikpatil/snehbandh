import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getResident } from "@/lib/residents/residentData";
import { canManageStaff } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/requireStaff";
import { removeDetails } from "../../actions";
import { RemovedNote } from "../RightsSection";
import { RemoveDetailsForm } from "./RemoveDetailsForm";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function RemoveDetailsPage({
  params,
  searchParams,
}: PageProps<"/[lang]/admin/residents/[id]/remove">) {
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
  const text = dict.residents;
  const allowed = canManageStaff(me.role);
  const [found, query] = await Promise.all([allowed ? getResident(id) : null, searchParams]);
  const r = found?.resident;
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="residents">
      <p>
        <Link href={r ? `/${lang}/admin/residents/${r.id}` : `/${lang}/admin/residents`} className={link}>
          {r ? text.backToResident.replace("{name}", r.full_name) : text.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">
        {r ? text.rights.removeHeading.replace("{name}", r.full_name) : text.rights.remove}
      </h1>
      {!allowed ? (
        <p className="mt-3 text-lg">{text.rights.onlySuperAdmins}</p>
      ) : !r ? (
        <p className="mt-3 text-lg">{text.notFound}</p>
      ) : r.details_removed_on ? (
        <RemovedNote text={text.rights} resident={r} />
      ) : (
        <>
          <p className="mt-3">{text.rights.removeExplain}</p>
          <RemoveDetailsForm
            dict={dict}
            action={removeDetails.bind(null, lang, r.id)}
            startReason={query.reason === "keeping_period" ? "keeping_period" : ""}
          />
        </>
      )}
    </StaffShell>
  );
}
