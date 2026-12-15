import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { longDate } from "@/lib/dates";
import { listPastKeeping } from "@/lib/residents/residentRights";
import { canManageStaff } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/requireStaff";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function KeepingPage({ params }: PageProps<"/[lang]/admin/residents/keeping">) {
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
  const text = dict.residents;
  const allowed = canManageStaff(me.role);
  const due = allowed ? await listPastKeeping() : [];
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="residents">
      <p>
        <Link href={`/${lang}/admin/residents`} className={link}>
          {text.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{text.rights.keepingHeading}</h1>
      {!allowed ? (
        <p className="mt-3 text-lg">{text.rights.onlySuperAdmins}</p>
      ) : (
        <>
          <p className="mt-3">{text.rights.keepingIntro}</p>
          {due.length === 0 ? <p className="mt-3 font-semibold">{text.rights.keepingNone}</p> : null}
          <ul className="mt-3 space-y-3">
            {due.map((r) => (
              <li key={r.id} className="rounded-xl border-2 border-sand bg-white p-4">
                <Link href={`/${lang}/admin/residents/${r.id}`} className={link}>
                  {text.rights.keepingItem.replace("{name}", r.full_name).replace("{date}", longDate(r.last_day))}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </StaffShell>
  );
}
