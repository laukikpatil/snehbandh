import type { Metadata, MetadataRoute } from "next";
import { sitePages, siteUrl, type SitePath } from "@/content/site";
import { defaultLocale, locales, type Locale } from "@/i18n/config";

/** The full public address of a page in one language. */
export function pageUrl(lang: Locale, path: SitePath): string {
  return `${siteUrl}/${lang}${path}`;
}

/** The same page in every language, plus the version for anyone else. */
function languageVersions(path: SitePath): Record<string, string> {
  const versions: Record<string, string> = {};
  for (const lang of locales) versions[lang] = pageUrl(lang, path);
  versions["x-default"] = pageUrl(defaultLocale, path);
  return versions;
}

/**
 * Search-engine and link-preview details for a page: its main address,
 * its other language versions, and what WhatsApp or Facebook show when the
 * link is shared.
 */
export function pageMetadata(
  lang: Locale,
  path: SitePath,
  text: { title?: string; description: string; siteName: string },
): Metadata {
  return {
    ...(text.title ? { title: text.title } : {}),
    description: text.description,
    alternates: { canonical: pageUrl(lang, path), languages: languageVersions(path) },
    openGraph: {
      type: "website",
      siteName: text.siteName,
      ...(text.title ? { title: text.title } : {}),
      description: text.description,
      url: pageUrl(lang, path),
      locale: `${lang}_IN`,
    },
  };
}

/** Every public page in every language, for the sitemap. */
export function sitemapEntries(): MetadataRoute.Sitemap {
  return locales.flatMap((lang) =>
    sitePages.map(({ path }) => ({
      url: pageUrl(lang, path),
      priority: path === "" ? 1 : 0.8,
      alternates: { languages: languageVersions(path) },
    })),
  );
}
