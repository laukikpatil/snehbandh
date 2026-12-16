import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ButtonLink";
import { PageSection } from "@/components/PageTemplate";
import { PlaceholderImage } from "@/components/Placeholder";
import { SitePhoto } from "@/components/SitePhoto";
import { siteContent } from "@/lib/content/publicContent";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { pageMetadata } from "@/lib/seo";
import { HomeContact } from "./HomeContact";

const textLink = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "", { description: dict.site.description, siteName: dict.site.name });
}

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const { home, placeholder } = dict;
  const content = await siteContent();
  const intro = content.text.home_intro;
  const cardPhotos = {
    rooms: Object.values(content.roomPhotos)[0],
    life: content.gallery[0],
    events: content.events.find((e) => e.photo)?.photo ?? undefined,
  };

  return (
    <>
      <section className="grid gap-6 rounded-2xl bg-sand px-6 py-8 sm:px-10 sm:py-12 md:grid-cols-2 md:items-center">
        <div>
          {intro ? null : <p className="mb-3 inline-block rounded bg-white px-2 font-semibold">{placeholder.tag}</p>}
          <h1 className="text-3xl font-bold leading-tight text-leaf-dark sm:text-5xl">
            {home.heading}
          </h1>
          <p className="mt-4 whitespace-pre-line text-xl text-ink-soft">{intro ?? home.intro}</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href={`/${lang}/enquire`}>{home.enquire}</ButtonLink>
            <ButtonLink href={`/${lang}/visit`} variant="secondary">
              {home.visit}
            </ButtonLink>
          </div>
          <HomeContact dict={dict} />
        </div>
        {content.homePhoto ? (
          <SitePhoto photo={content.homePhoto} className="h-56 sm:h-80" priority />
        ) : (
          <PlaceholderImage text={home.heroPhoto} className="h-56 bg-white sm:h-80" />
        )}
      </section>

      <PageSection id="offer" heading={home.offerHeading}>
        <ul className="grid gap-4 sm:grid-cols-3">
          {home.offers.map((offer) => (
            <li key={offer.title} className="rounded-xl border border-sand bg-white p-5">
              <h3 className="text-xl font-semibold text-leaf">{offer.title}</h3>
              <p className="mt-2 text-ink-soft">{offer.body}</p>
            </li>
          ))}
        </ul>
      </PageSection>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {[
          { id: "rooms", heading: home.roomsHeading, body: home.roomsBody, link: home.roomsLink },
          { id: "life", heading: home.lifeHeading, body: home.lifeBody, link: home.lifeLink },
          { id: "events", heading: home.eventsHeading, body: home.eventsBody, link: home.eventsLink },
        ].map((part) => (
          <section key={part.id} aria-labelledby={`${part.id}-heading`} className="rounded-xl bg-white p-5">
            {cardPhotos[part.id as keyof typeof cardPhotos] ? (
              <SitePhoto photo={cardPhotos[part.id as keyof typeof cardPhotos]!} className="h-48" />
            ) : (
              <PlaceholderImage text={placeholder.photo} className="h-48" />
            )}
            <h2 id={`${part.id}-heading`} className="mt-4 text-2xl font-bold text-leaf-dark">
              {part.heading}
            </h2>
            <p className="mt-2 text-ink-soft">{part.body}</p>
            <Link href={`/${lang}/${part.id}`} className={textLink}>
              {part.link}
            </Link>
          </section>
        ))}
      </div>

      <section aria-labelledby="visit-heading" className="mt-10 rounded-2xl border-4 border-sand bg-white px-6 py-8 sm:px-10">
        <h2 id="visit-heading" className="text-2xl font-bold text-leaf-dark">
          {home.visitHeading}
        </h2>
        <p className="mt-2 max-w-2xl text-lg">{home.visitBody}</p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
          <ButtonLink href={`/${lang}/visit`}>{home.visit}</ButtonLink>
          <Link href={`/${lang}/faq`} className={textLink}>
            {home.faqLink}
          </Link>
        </div>
      </section>
    </>
  );
}
