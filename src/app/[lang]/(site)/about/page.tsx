import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageSection, PageTemplate } from "@/components/PageTemplate";
import {
  Missing,
  PlaceholderBlock,
  PlaceholderImage,
} from "@/components/Placeholder";
import { organisation } from "@/content/organisation";
import { Paragraphs } from "@/components/Paragraphs";
import { SitePhoto } from "@/components/SitePhoto";
import { isLocale } from "@/i18n/config";
import { siteContent } from "@/lib/content/publicContent";
import { getDictionary } from "@/i18n/dictionaries";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/about">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "/about", {
    title: dict.about.title,
    description: dict.about.intro,
    siteName: dict.site.name,
  });
}

export default async function AboutPage({ params }: PageProps<"/[lang]/about">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { about, placeholder, registration } = await getDictionary(lang);
  const { text, team } = await siteContent();
  const numbers = [
    [registration.number, organisation.registrationNumber],
    [registration.eightyG, organisation.eightyG],
    [registration.twelveA, organisation.twelveA],
  ] as const;

  return (
    <PageTemplate title={about.title} intro={about.intro}>
      <PageSection id="story" heading={about.storyHeading}>
        {text.about_story ? (
          <Paragraphs text={text.about_story} className="max-w-2xl text-lg" />
        ) : (
          <PlaceholderBlock tag={placeholder.tag}>
            <p>{about.storyPlaceholder}</p>
          </PlaceholderBlock>
        )}
      </PageSection>

      <PageSection id="mission" heading={about.missionHeading}>
        {text.about_mission ? (
          <Paragraphs text={text.about_mission} className="max-w-2xl text-lg" />
        ) : (
          <PlaceholderBlock tag={placeholder.tag}>
            <p>{about.missionPlaceholder}</p>
          </PlaceholderBlock>
        )}
      </PageSection>

      <PageSection id="team" heading={about.teamHeading}>
        {team ? (
          <ul className="grid gap-4 sm:grid-cols-3">
            {team.map((member) => (
              <li key={member.id} className="rounded-xl border border-sand bg-white p-4">
                {member.photo ? (
                  <SitePhoto photo={member.photo} className="h-56" />
                ) : (
                  <PlaceholderImage text={placeholder.photo} className="h-40" />
                )}
                <h3 className="mt-3 text-xl font-semibold text-leaf">{member.name}</h3>
                <p className="text-ink-soft">{member.role}</p>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-3">
            {about.teamPlaceholders.map((member, index) => (
              <li key={index}>
                <PlaceholderBlock tag={placeholder.tag}>
                  <PlaceholderImage text={placeholder.photo} className="h-40" />
                  <h3 className="mt-3 text-xl font-semibold text-leaf">
                    {member.name}
                  </h3>
                  <p className="text-ink-soft">{member.role}</p>
                </PlaceholderBlock>
              </li>
            ))}
          </ul>
        )}
      </PageSection>

      <PageSection id="registration" heading={about.registrationHeading}>
        <p className="max-w-2xl">{about.registrationIntro}</p>
        <dl className="mt-4 rounded-xl border border-sand bg-white">
          {numbers.map(([label, value]) => (
            <div
              key={label}
              className="flex flex-col gap-1 border-b border-sand px-5 py-4 last:border-b-0 sm:flex-row sm:gap-4"
            >
              <dt className="font-semibold sm:w-72">{label}</dt>
              <dd>{value ?? <Missing text={placeholder.toBeAdded} />}</dd>
            </div>
          ))}
        </dl>
      </PageSection>
    </PageTemplate>
  );
}
