import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageTemplate } from "@/components/PageTemplate";
import { PlaceholderBlock } from "@/components/Placeholder";
import { siteContent } from "@/lib/content/publicContent";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { pageMetadata } from "@/lib/seo";
import { MAX_VISITORS, timeOfDayOptions } from "@/lib/visits/visit";
import { VisitForm } from "./VisitForm";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/visit">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "/visit", {
    title: dict.visit.title,
    description: dict.visit.intro,
    siteName: dict.site.name,
  });
}

export default async function VisitPage({ params }: PageProps<"/[lang]/visit">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const content = await siteContent();
  const { visit } = dict;

  return (
    <PageTemplate title={visit.title} intro={visit.intro}>
      <section aria-labelledby="hours-heading" className="mt-8 max-w-2xl">
        <h2 id="hours-heading" className="mb-3 text-xl font-bold text-leaf-dark">
          {visit.hoursHeading}
        </h2>
        <PlaceholderBlock tag={dict.placeholder.tag}>
          <p>{visit.hoursPlaceholder}</p>
        </PlaceholderBlock>
      </section>
      <VisitForm
        lang={lang}
        text={visit}
        forms={dict.forms}
        times={timeOfDayOptions.map((value) => ({ value, label: visit.times[value] }))}
        maxVisitors={MAX_VISITORS}
        phone={content.phones[0] ?? null}
        whatsapp={content.whatsapp}
      />
    </PageTemplate>
  );
}
