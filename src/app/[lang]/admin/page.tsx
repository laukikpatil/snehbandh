import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { newCounts } from "@/lib/inbox/inboxData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";

export default async function TodayPage({ params }: PageProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Today lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function Today({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const staff = await requireStaff(lang);
  const counts = await newCounts();
  const text = dict.today;
  const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";
  return (
    <StaffShell lang={lang} dict={dict} staff={staff} current="today">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-xl">{text.greeting.replace("{name}", staff.name)}</p>
      <p className="mt-2 text-lg text-ink-soft">{text.intro}</p>
      <section aria-labelledby="inbox-heading" className="mt-8 rounded-2xl border-2 border-leaf bg-white p-6">
        <h2 id="inbox-heading" className="text-2xl font-bold text-leaf-dark">
          {text.inboxHeading}
        </h2>
        <ul className="mt-3 space-y-1 text-lg">
          <li>{countText(text.newEnquiries, counts.enquiries)}</li>
          <li>{countText(text.newVisits, counts.visits)}</li>
        </ul>
        <Link href={`/${lang}/admin/inbox`} className={link}>
          {text.openInbox}
        </Link>
      </section>
      <section aria-labelledby="coming-heading" className="mt-8 rounded-2xl bg-sand p-6">
        <h2 id="coming-heading" className="text-2xl font-bold text-leaf-dark">
          {text.comingHeading}
        </h2>
        <ul className="mt-3 list-disc space-y-1 pl-6 text-lg">
          {text.coming.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <ul className="mt-6 space-y-1">
        <li>
          <Link href={`/${lang}/admin/rooms`} className={link}>
            {text.manageRooms}
          </Link>
        </li>
      </ul>
      {canManageStaff(staff.role) ? (
        <ul className="space-y-1">
          <li>
            <Link href={`/${lang}/admin/staff`} className={link}>
              {text.manageStaff}
            </Link>
          </li>
          <li>
            <Link href={`/${lang}/admin/changes`} className={link}>
              {text.readChanges}
            </Link>
          </li>
        </ul>
      ) : null}
    </StaffShell>
  );
}

function countText(words: { zero: string; one: string; other: string }, count: number): string {
  if (count === 0) return words.zero;
  if (count === 1) return words.one;
  return words.other.replace("{count}", String(count));
}
