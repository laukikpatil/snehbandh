import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { dateTimeInIndia, longDate } from "@/lib/dates";
import { listEnquiries, listVisits, listVolunteers } from "@/lib/inbox/inboxData";
import type { InboxKind } from "@/lib/inbox/statuses";
import { requireStaff } from "@/lib/staff/requireStaff";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function InboxPage({ params, searchParams }: PageProps<"/[lang]/admin/inbox">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <InboxScreen lang={lang} dict={dict} searchParams={searchParams} />
    </Suspense>
  );
}

async function InboxScreen({
  lang,
  dict: fullDict,
  searchParams,
}: {
  lang: string;
  dict: Dictionary;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const dict = fullDict.admin;
  const me = await requireStaff(lang);
  const showAll = (await searchParams).show === "all";
  const [enquiries, visits, volunteers] = await Promise.all([
    listEnquiries(!showAll),
    listVisits(!showAll),
    listVolunteers(!showAll),
  ]);
  const help: Record<string, string> = fullDict.volunteer.help;
  const text = dict.inbox;
  const times: Record<string, string> = fullDict.visit.times;

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="inbox">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-lg">{text.intro}</p>
      <p className="mt-3 flex flex-wrap items-center gap-x-3">
        <span>{showAll ? text.showAll : text.showOpen}</span>
        <Link href={`/${lang}/admin/inbox${showAll ? "" : "?show=all"}`} className={link}>
          {showAll ? text.toOpen : text.toAll}
        </Link>
      </p>

      <section aria-labelledby="enquiries-heading" className="mt-8">
        <h2 id="enquiries-heading" className="text-2xl font-bold text-leaf-dark">
          {text.enquiriesHeading}
        </h2>
        {enquiries.length === 0 ? <p className="mt-3">{text.noEnquiries}</p> : null}
        <ul className="mt-3 space-y-3">
          {enquiries.map((e) => (
            <Row
              key={e.id}
              lang={lang}
              dict={dict}
              kind="enquiry"
              id={e.id}
              name={e.name}
              status={text.enquiryStatus[e.status]}
              isNew={e.status === "new"}
              line={text.received.replace("{when}", dateTimeInIndia(e.created_at))}
            />
          ))}
        </ul>
      </section>

      <section aria-labelledby="visits-heading" className="mt-10">
        <h2 id="visits-heading" className="text-2xl font-bold text-leaf-dark">
          {text.visitsHeading}
        </h2>
        {visits.length === 0 ? <p className="mt-3">{text.noVisits}</p> : null}
        <ul className="mt-3 space-y-3">
          {visits.map((v) => (
            <Row
              key={v.id}
              lang={lang}
              dict={dict}
              kind="visit"
              id={v.id}
              name={v.name}
              status={text.visitStatus[v.status]}
              isNew={v.status === "new"}
              line={text.visitOn
                .replace("{date}", longDate(v.visit_date))
                .replace("{time}", (times[v.time_of_day] ?? v.time_of_day).toLowerCase())}
            />
          ))}
        </ul>
      </section>

      <section aria-labelledby="volunteers-heading" className="mt-10">
        <h2 id="volunteers-heading" className="text-2xl font-bold text-leaf-dark">
          {text.volunteersHeading}
        </h2>
        {volunteers.length === 0 ? <p className="mt-3">{text.noVolunteers}</p> : null}
        <ul className="mt-3 space-y-3">
          {volunteers.map((v) => (
            <Row
              key={v.id}
              lang={lang}
              dict={dict}
              kind="volunteer"
              id={v.id}
              name={v.name}
              status={text.volunteerStatus[v.status]}
              isNew={v.status === "new"}
              line={text.helpWithLine.replace("{help}", v.help_with.map((h) => help[h] ?? h).join(", "))}
            />
          ))}
        </ul>
      </section>
    </StaffShell>
  );
}

function Row({
  lang,
  dict,
  kind,
  id,
  name,
  status,
  isNew,
  line,
}: {
  lang: string;
  dict: Dictionary["admin"];
  kind: InboxKind;
  id: string;
  name: string;
  status: string;
  isNew: boolean;
  line: string;
}) {
  const text = dict.inbox;
  const folder: Record<InboxKind, string> = { enquiry: "enquiries", visit: "visits", volunteer: "volunteers" };
  const href = `/${lang}/admin/inbox/${folder[kind]}/${id}`;
  return (
    <li className={`rounded-xl border-2 bg-white p-4 ${isNew ? "border-leaf" : "border-sand"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-lg font-bold">{name}</p>
        <p className="font-semibold">
          <span
            aria-hidden="true"
            className={`mr-2 inline-block h-3 w-3 rounded-full ${isNew ? "bg-saffron" : "bg-sand"}`}
          />
          {status}
        </p>
      </div>
      <p className="text-ink-soft">{line}</p>
      <Link
        href={href}
        aria-label={text.openLabel.replace("{kind}", text.kinds[kind]).replace("{name}", name)}
        className={link}
      >
        {text.open}
      </Link>
    </li>
  );
}
