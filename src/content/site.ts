// The site's public address and its pages. The sitemap, the menu and the
// footer all use this list, so a new page is added here once.

/** Where the live site will be. Change here if the domain changes. */
export const siteUrl = "https://www.snehabandh.org";

export const sitePages = [
  { key: "home", path: "" },
  { key: "about", path: "/about" },
  { key: "rooms", path: "/rooms" },
  { key: "life", path: "/life" },
  { key: "enquire", path: "/enquire" },
  { key: "visit", path: "/visit" },
  { key: "faq", path: "/faq" },
  { key: "contact", path: "/contact" },
] as const;

export type SitePath = (typeof sitePages)[number]["path"];
