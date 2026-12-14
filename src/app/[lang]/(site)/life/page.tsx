import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageSection, PageTemplate } from "@/components/PageTemplate";
import { PlaceholderBlock, PlaceholderImage } from "@/components/Placeholder";
import { SitePhoto } from "@/components/SitePhoto";
import { siteContent } from "@/lib/content/publicContent";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { pageMetadata } from "@/lib/seo";

// Number of empty picture frames shown until real photographs arrive.
const GALLERY_PLACEHOLDERS = 6;

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/life">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "/life", {
    title: dict.life.title,
    description: dict.life.intro,
    siteName: dict.site.name,
  });
}

export default async function LifePage({ params }: PageProps<"/[lang]/life">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { life, placeholder } = await getDictionary(lang);
  const { gallery } = await siteContent();

  return (
    <PageTemplate title={life.title} intro={life.intro}>
      <PageSection id="routine" heading={life.routineHeading}>
        <PlaceholderBlock tag={placeholder.tag}>
          <dl>
            {life.routine.map((part) => (
              <div
                key={part.time}
                className="flex flex-col gap-1 border-b border-sand py-3 last:border-b-0 sm:flex-row sm:gap-4"
              >
                <dt className="font-semibold text-leaf sm:w-40">{part.time}</dt>
                <dd>{part.placeholder}</dd>
              </div>
            ))}
          </dl>
        </PlaceholderBlock>
      </PageSection>

      <PageSection id="activities" heading={life.activitiesHeading}>
        <PlaceholderBlock tag={placeholder.tag}>
          <p>{life.activitiesPlaceholder}</p>
        </PlaceholderBlock>
      </PageSection>

      <PageSection id="gallery" heading={life.galleryHeading}>
        {gallery.length > 0 ? (
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {gallery.map((photo) => (
              <li key={photo.src}>
                <SitePhoto photo={photo} className="h-40 sm:h-48" />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {Array.from({ length: GALLERY_PLACEHOLDERS }, (_, index) => (
              <li key={index}>
                <PlaceholderImage text={placeholder.photo} className="h-40 sm:h-48" />
              </li>
            ))}
          </ul>
        )}
      </PageSection>
    </PageTemplate>
  );
}
