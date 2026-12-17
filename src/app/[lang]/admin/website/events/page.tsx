import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listEvents, type StoredEvent } from "@/lib/content/contentData";
import { shortTime } from "@/lib/content/events";
import { clockTime, longDate, todayInIndia } from "@/lib/dates";
import { requireStaff } from "@/lib/staff/requireStaff";
import { ListItem, SavedNotice } from "../ListItems";
import { WebsiteScreen } from "../WebsiteScreen";

const button =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark";

export default async function EventsPage({ params, searchParams }: PageProps<"/[lang]/admin/website/events">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} dict={dict.admin} searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({
  lang,
  dict,
  searchParams,
}: {
  lang: string;
  dict: Dictionary["admin"];
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireStaff(lang);
  const [events, query] = await Promise.all([listEvents(), searchParams]);
  const text = dict.website.events;
  // Read after the database, which already makes this screen wait for a request.
  const today = todayInIndia(new Date());
  const upcoming = events.filter((e) => e.event_date >= today).reverse();
  const past = events.filter((e) => e.event_date < today);
  const when = (e: StoredEvent) => {
    const start = shortTime(e.start_time);
    return start ? text.when.replace("{date}", longDate(e.event_date)).replace("{time}", clockTime(start)) : longDate(e.event_date);
  };
  const list = (heading: string, id: string, items: StoredEvent[]) =>
    items.length === 0 ? null : (
      <section aria-labelledby={id} className="mt-8">
        <h2 id={id} className="text-2xl font-bold text-leaf-dark">
          {heading}
        </h2>
        <ul className="mt-3 space-y-3">
          {items.map((e) => (
            <ListItem
              key={e.id}
              title={e.cancelled ? `${e.title} (${text.cancelledTag})` : e.title}
              detail={`${when(e)} · ${e.place}`}
              hidden={!e.active}
              hiddenLabel={text.hidden}
              href={`/${lang}/admin/website/events/${e.id}`}
              linkText={text.edit}
              linkLabel={text.editLabel.replace("{name}", e.title)}
            />
          ))}
        </ul>
      </section>
    );
  return (
    <WebsiteScreen lang={lang} dict={dict} me={me} heading={text.heading} intro={text.intro} publicPage="/events">
      <SavedNotice show={query.saved === "1"} text={dict.website.saved} />
      <p className="mt-4">
        <Link href={`/${lang}/admin/website/events/new`} className={button}>
          {text.add}
        </Link>
      </p>
      {events.length === 0 ? <p className="mt-6 text-lg">{text.none}</p> : null}
      {list(text.upcomingHeading, "upcoming-heading", upcoming)}
      {list(text.pastHeading, "past-heading", past)}
    </WebsiteScreen>
  );
}
