import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

// The pages shown in the menu and the footer, in order. Add a page here
// (and its name under "nav" in the dictionary) when it is built.
const pages = [
  { key: "home", path: "" },
  { key: "about", path: "/about" },
  { key: "rooms", path: "/rooms" },
  { key: "life", path: "/life" },
  { key: "enquire", path: "/enquire" },
  { key: "visit", path: "/visit" },
  { key: "faq", path: "/faq" },
  { key: "contact", path: "/contact" },
] as const satisfies readonly { key: keyof Dictionary["nav"]; path: string }[];

export type NavItem = { href: string; label: string };

export function getNavItems(lang: Locale, dict: Dictionary): NavItem[] {
  return pages.map(({ key, path }) => ({
    href: `/${lang}${path}`,
    label: dict.nav[key],
  }));
}
