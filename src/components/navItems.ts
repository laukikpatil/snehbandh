import { sitePages } from "@/content/site";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

// The pages shown in the menu and the footer, in the order of sitePages.
// A new page goes in src/content/site.ts, with its menu name under "nav".
export type NavItem = { href: string; label: string };

/** Pages for the footer; with `menuOnly`, only those in the top menu. */
export function getNavItems(lang: Locale, dict: Dictionary, { menuOnly = false } = {}): NavItem[] {
  const names: Record<(typeof sitePages)[number]["key"], string> = dict.nav;
  return sitePages
    .filter((page) => !menuOnly || page.menu)
    .map(({ key, path }) => ({ href: `/${lang}${path}`, label: names[key] }));
}
