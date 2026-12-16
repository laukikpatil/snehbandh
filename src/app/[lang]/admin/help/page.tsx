import { notFound } from "next/navigation";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/staff/requireStaff";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

// Waits inside the staff layout's "Loading…" while the sign-in is checked.
export default async function HelpPage({ params }: PageProps<"/[lang]/admin/help">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const text = dict.help;

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="help">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-2 max-w-3xl text-lg">{text.intro}</p>
      <nav aria-label={text.contentsLabel} className="mt-4">
        <ul className="grid gap-x-6 sm:grid-cols-2">
          {text.topics.map((topic) => (
            <li key={topic.id}>
              <a href={`#${topic.id}`} className={link}>
                {topic.heading}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {text.topics.map((topic) => (
        <section
          key={topic.id}
          id={topic.id}
          aria-labelledby={`${topic.id}-heading`}
          className="mt-6 scroll-mt-4 rounded-xl border-2 border-sand bg-white p-4"
        >
          <h2 id={`${topic.id}-heading`} className="text-2xl font-bold text-leaf-dark">
            {topic.heading}
          </h2>
          {"superAdminOnly" in topic && topic.superAdminOnly ? <p className="mt-1 text-ink-soft">{text.superOnly}</p> : null}
          <ol className="mt-3 list-decimal space-y-2 pl-6">
            {topic.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
      ))}
      <p className="mt-6 text-lg">{text.stuck}</p>
    </StaffShell>
  );
}
