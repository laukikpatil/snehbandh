import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listBeds } from "@/lib/bookings/bookingData";
import { listResidents, type ResidentSummary } from "@/lib/residents/residentData";
import { listPastKeeping } from "@/lib/residents/residentRights";
import { canManageStaff } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/requireStaff";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function ResidentsPage({ params }: PageProps<"/[lang]/admin/residents">) {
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
  const superAdmin = canManageStaff(me.role);
  const [residents, beds, due] = await Promise.all([listResidents(), listBeds(), superAdmin ? listPastKeeping() : []]);
  const text = dict.residents;
  const where = (bedId: string | null) => {
    const bed = beds.find((b) => b.id === bedId);
    return bed ? text.where.replace("{room}", bed.roomLabel).replace("{bed}", bed.label) : null;
  };
  const groups: { key: ResidentSummary["state"]; heading: string; none: string }[] = [
    { key: "staying", heading: text.stayingHeading, none: text.noneStaying },
    { key: "coming", heading: text.comingHeading, none: text.noneComing },
    { key: "past", heading: text.pastHeading, none: text.nonePast },
  ];

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="residents">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-2 text-lg">{text.intro}</p>
      <p>
        <Link href={`/${lang}/admin/bookings`} className={link}>
          {text.bookingsLink}
        </Link>
      </p>
      {due.length > 0 ? (
        <p className="mt-3 rounded-xl border-2 border-leaf bg-white p-4">
          <Link href={`/${lang}/admin/residents/keeping`} className={link}>
            {text.rights.keepingLink.replace("{count}", String(due.length))}
          </Link>
        </p>
      ) : null}
      {groups.map((group) => {
        const people = residents.filter((r) => r.state === group.key);
        return (
          <section key={group.key} aria-labelledby={`${group.key}-heading`} className="mt-8">
            <h2 id={`${group.key}-heading`} className="text-2xl font-bold text-leaf-dark">
              {group.heading}
            </h2>
            {people.length === 0 ? (
              <p className="mt-2 text-ink-soft">{group.none}</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {people.map((r) => (
                  <li key={r.id} className="rounded-xl border-2 border-sand bg-white p-4">
                    <Link
                      href={`/${lang}/admin/residents/${r.id}`}
                      aria-label={text.openLabel.replace("{name}", r.fullName)}
                      className="inline-flex min-h-12 items-center text-xl font-bold text-leaf underline underline-offset-4"
                    >
                      {r.fullName}
                    </Link>
                    {where(r.bedId) ? <p className="text-ink-soft">{where(r.bedId)}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </StaffShell>
  );
}
