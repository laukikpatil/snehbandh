import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/staff/requireStaff";

export default async function WebsitePage({ params }: PageProps<"/[lang]/admin/website">) {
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
  const text = dict.website;
  const sections = (["contact", "text", "questions", "team", "events", "photos"] as const).map((key) => ({ key, ...text.sections[key] }));
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="website">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-lg">{text.intro}</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {sections.map((s) => (
          <li key={s.key}>
            <Link
              href={`/${lang}/admin/website/${s.key}`}
              className="block min-h-12 rounded-xl border-2 border-sand bg-white p-4 hover:border-leaf"
            >
              <span className="block text-xl font-semibold text-leaf-dark underline underline-offset-4">{s.title}</span>
              <span className="mt-1 block text-ink">{s.body}</span>
            </Link>
          </li>
        ))}
      </ul>
    </StaffShell>
  );
}
