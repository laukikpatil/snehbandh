// The site's public address and its pages. The sitemap, the menu and the
// footer all use this list, so a new page is added here once.

/** Where the live site will be. Change here if the domain changes. */
export const siteUrl = "https://www.snehabandh.org";

// "menu: false" pages appear in the footer and sitemap, not the top menu.
export const sitePages = [
  { key: "home", path: "", menu: true },
  { key: "about", path: "/about", menu: true },
  { key: "rooms", path: "/rooms", menu: true },
  { key: "life", path: "/life", menu: true },
  { key: "events", path: "/events", menu: true },
  { key: "enquire", path: "/enquire", menu: true },
  { key: "visit", path: "/visit", menu: true },
  { key: "volunteer", path: "/volunteer", menu: true },
  { key: "faq", path: "/faq", menu: true },
  { key: "contact", path: "/contact", menu: true },
  { key: "privacy", path: "/privacy", menu: false },
] as const;

export type SitePath = (typeof sitePages)[number]["path"];
