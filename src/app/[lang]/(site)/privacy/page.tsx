import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageSection, PageTemplate } from "@/components/PageTemplate";
import { PlaceholderBlock } from "@/components/Placeholder";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "/privacy", {
    title: dict.privacy.title,
    description: dict.privacy.intro,
    siteName: dict.site.name,
  });
}

/** The privacy notice. Marked as a draft until Snehabandh approves the wording. */
export default async function PrivacyPage({ params }: PageProps<"/[lang]/privacy">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { privacy } = await getDictionary(lang);

  return (
    <PageTemplate title={privacy.title} intro={privacy.intro}>
      <div className="mt-8">
        <PlaceholderBlock tag={privacy.draftTag}>
          <p className="text-lg">{privacy.draftNote}</p>
        </PlaceholderBlock>
      </div>
      <p className="mt-6 text-ink-soft">
        {privacy.updatedLabel}: {privacy.updated}
      </p>
      {privacy.sections.map((section) => (
        <PageSection key={section.id} id={section.id} heading={section.heading}>
          <div className="max-w-2xl space-y-3 text-lg">
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </PageSection>
      ))}
    </PageTemplate>
  );
}
