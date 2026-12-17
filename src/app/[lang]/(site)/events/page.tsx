import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSection, PageTemplate } from "@/components/PageTemplate";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { splitEvents } from "@/lib/content/events";
import { siteContent } from "@/lib/content/publicContent";
import { todayInIndia } from "@/lib/dates";
import { pageMetadata } from "@/lib/seo";
import { EventCard } from "./EventCard";

export async function generateMetadata({ params }: PageProps<"/[lang]/events">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "/events", { title: dict.events.title, description: dict.events.intro, siteName: dict.site.name });
}

export default async function EventsPage({ params }: PageProps<"/[lang]/events">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageTemplate title={dict.events.title} intro={dict.events.intro}>
      <Suspense fallback={<p className="mt-10 text-lg">{dict.events.loading}</p>}>
        <EventLists dict={dict} />
      </Suspense>
    </PageTemplate>
  );
}

/** Which events are still to come depends on today's date, so this part is worked out for each visit. */
async function EventLists({ dict }: { dict: Dictionary }) {
  const content = await siteContent();
  await io();
  const { upcoming, past } = splitEvents(content.events, todayInIndia(new Date()));
  const text = dict.events;
  const contact = { dict, phone: content.phones[0] ?? null, whatsapp: content.whatsapp };
  return (
    <>
      <PageSection id="upcoming" heading={text.upcomingHeading}>
        {upcoming.length === 0 ? (
          <p className="text-lg">{text.noneUpcoming}</p>
        ) : (
          <ul className="grid gap-6 md:grid-cols-2">
            {upcoming.map((e) => (
              <EventCard key={e.id} event={e} upcoming {...contact} />
            ))}
          </ul>
        )}
      </PageSection>
      <PageSection id="past" heading={text.pastHeading}>
        {past.length === 0 ? (
          <p className="text-lg">{text.nonePast}</p>
        ) : (
          <ul className="grid gap-6 md:grid-cols-2">
            {past.map((e) => (
              <EventCard key={e.id} event={e} upcoming={false} {...contact} />
            ))}
          </ul>
        )}
      </PageSection>
    </>
  );
}
