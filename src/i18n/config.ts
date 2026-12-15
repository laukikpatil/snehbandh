// Supported languages. A language listed in draftLocales works on the site
// (with a "draft translation" notice) but is not offered to browsers
// automatically and is hidden from search engines until it is approved.
export const locales = ["en", "mr"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** Marathi is a draft until a Marathi speaker at Snehabandh has checked it. */
export const draftLocales: readonly Locale[] = ["mr"];

/** Languages offered to browsers and search engines. */
export const publishedLocales: readonly Locale[] = locales.filter((lang) => !draftLocales.includes(lang));

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function isDraftLocale(lang: Locale): boolean {
  return draftLocales.includes(lang);
}

/** Picks the best published language from a browser Accept-Language header. */
export function pickLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return defaultLocale;
  const preferred = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      const weight = q === undefined ? 1 : Number(q);
      return { tag: tag.toLowerCase(), weight: Number.isNaN(weight) ? 0 : weight };
    })
    .filter((entry) => entry.tag && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight);
  for (const { tag } of preferred) {
    const base = tag.split("-")[0];
    if (isLocale(base) && publishedLocales.includes(base)) return base;
  }
  return defaultLocale;
}

/** The same address in another language, e.g. "/en/rooms" -> "/mr/rooms". */
export function swapLocale(pathname: string, to: Locale): string {
  const [, first = "", ...rest] = pathname.split("/");
  const tail = isLocale(first) ? rest : [first, ...rest].filter(Boolean);
  return `/${[to, ...tail].filter(Boolean).join("/")}`;
}
