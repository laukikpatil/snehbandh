import { sitePages } from "@/content/site";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

// The pages shown in the menu and the footer, in the order of sitePages.
// A new page goes in src/content/site.ts, with its menu name under "nav".
export type NavItem = { href: string; label: string };

export function getNavItems(lang: Locale, dict: Dictionary): NavItem[] {
  const names: Record<(typeof sitePages)[number]["key"], string> = dict.nav;
  return sitePages.map(({ key, path }) => ({ href: `/${lang}${path}`, label: names[key] }));
}
