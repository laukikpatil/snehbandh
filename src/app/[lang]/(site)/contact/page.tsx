import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactCard } from "@/components/ContactCard";
import { PageSection, PageTemplate } from "@/components/PageTemplate";
import {
  Missing,
  PlaceholderBlock,
  PlaceholderImage,
} from "@/components/Placeholder";
import { Paragraphs } from "@/components/Paragraphs";
import { isLocale } from "@/i18n/config";
import { siteContent } from "@/lib/content/publicContent";
import { getDictionary } from "@/i18n/dictionaries";
import { pageMetadata } from "@/lib/seo";
import { mailHref, telHref, whatsappHref } from "@/lib/contactLinks";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/contact">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "/contact", {
    title: dict.contact.title,
    description: dict.contact.intro,
    siteName: dict.site.name,
  });
}

const linkClass =
  "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function ContactPage({
  params,
}: PageProps<"/[lang]/contact">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const { contact, placeholder } = dict;
  const { phones, whatsapp, email, text } = await siteContent();
  const directions = [text.directions_road, text.directions_rail];
  const missing = <Missing text={placeholder.toBeAdded} />;

  return (
    <PageTemplate title={contact.title} intro={contact.intro}>
      <PageSection id="details" heading={contact.detailsHeading}>
        <ul className="grid gap-4 sm:grid-cols-2">
          <ContactCard title={contact.phone} hint={contact.phoneHint}>
            {phones.length > 0 ? (
              <ul>
                {phones.map((phone) => (
                  <li key={phone}>
                    <a href={telHref(phone)} className={linkClass}>
                      {phone}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              missing
            )}
          </ContactCard>
          <ContactCard title={contact.whatsapp} hint={contact.whatsappHint}>
            {whatsapp ? (
              <a href={whatsappHref(whatsapp)} className={linkClass}>
                {whatsapp}
              </a>
            ) : (
              missing
            )}
          </ContactCard>
          <ContactCard title={contact.email} hint={contact.emailHint}>
            {email ? (
              <a href={mailHref(email)} className={`${linkClass} break-all`}>
                {email}
              </a>
            ) : (
              missing
            )}
          </ContactCard>
          <ContactCard title={contact.visitingHours} hint={contact.visitingHoursHint}>
            {text.visiting_hours ? <p>{text.visiting_hours}</p> : missing}
          </ContactCard>
          <ContactCard title={contact.address}>
            <address className="not-italic">
              <p className="font-semibold">{dict.site.name}</p>
              {dict.address.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </address>
          </ContactCard>
        </ul>
      </PageSection>

      <PageSection id="map" heading={contact.mapHeading}>
        <PlaceholderImage text={placeholder.map} className="h-64" />
      </PageSection>

      <PageSection id="reach" heading={contact.reachHeading}>
        <div className="grid gap-4 sm:grid-cols-2">
          {contact.reach.map((way, index) => {
            const given = directions[index];
            return (
              <div key={way.title}>
                <h3 className="mb-2 text-xl font-semibold text-leaf">{way.title}</h3>
                {given ? (
                  <Paragraphs text={given} />
                ) : (
                  <PlaceholderBlock tag={placeholder.tag}>
                    <p>{way.placeholder}</p>
                  </PlaceholderBlock>
                )}
              </div>
            );
          })}
        </div>
      </PageSection>
    </PageTemplate>
  );
}
