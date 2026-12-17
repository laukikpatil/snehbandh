import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageSection, PageTemplate } from "@/components/PageTemplate";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { siteContent } from "@/lib/content/publicContent";
import { pageMetadata } from "@/lib/seo";
import { helpOptions } from "@/lib/volunteers/volunteer";
import { VolunteerForm } from "./VolunteerForm";

export async function generateMetadata({ params }: PageProps<"/[lang]/volunteer">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "/volunteer", { title: dict.volunteer.title, description: dict.volunteer.intro, siteName: dict.site.name });
}

export default async function VolunteerPage({ params }: PageProps<"/[lang]/volunteer">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const content = await siteContent();
  const text = dict.volunteer;
  return (
    <PageTemplate title={text.title} intro={text.intro}>
      <PageSection id="why" heading={text.whyHeading}>
        <p className="max-w-2xl text-lg">{text.why}</p>
      </PageSection>
      <VolunteerForm
        lang={lang}
        text={text}
        forms={dict.forms}
        helpOptions={helpOptions.map((value) => ({ value, label: text.help[value] }))}
        phone={content.phones[0] ?? null}
        whatsapp={content.whatsapp}
      />
    </PageTemplate>
  );
}
