import { describe, expect, it } from "vitest";
import { pageMetadata, pageUrl, sitemapEntries } from "./seo";

describe("pageUrl", () => {
  it("gives the full public address of a page", () => {
    expect(pageUrl("en", "")).toBe("https://www.snehabandh.org/en");
    expect(pageUrl("en", "/rooms")).toBe("https://www.snehabandh.org/en/rooms");
  });
});

describe("pageMetadata", () => {
  const metadata = pageMetadata("en", "/rooms", {
    title: "Rooms and facilities",
    description: "Comfortable rooms.",
    siteName: "Snehabandh",
  });

  it("names the page's main address and its language versions", () => {
    expect(metadata.alternates).toEqual({
      canonical: "https://www.snehabandh.org/en/rooms",
      languages: {
        en: "https://www.snehabandh.org/en/rooms",
        "x-default": "https://www.snehabandh.org/en/rooms",
      },
    });
  });

  it("gives link previews the page title, description and address", () => {
    expect(metadata.openGraph).toMatchObject({
      siteName: "Snehabandh",
      title: "Rooms and facilities",
      description: "Comfortable rooms.",
      url: "https://www.snehabandh.org/en/rooms",
      locale: "en_IN",
    });
  });

  it("keeps the draft Marathi pages out of search engines, and English in", () => {
    expect(metadata).not.toHaveProperty("robots");
    const marathi = pageMetadata("mr", "/rooms", { description: "खोल्या.", siteName: "स्नेहबंध" });
    expect(marathi.robots).toEqual({ index: false, follow: true });
    expect(marathi.alternates?.canonical).toBe("https://www.snehabandh.org/mr/rooms");
  });

  it("leaves the title out when the site's default title should be used", () => {
    const home = pageMetadata("en", "", { description: "Welcome.", siteName: "Snehabandh" });
    expect(home).not.toHaveProperty("title");
    expect(home.openGraph).not.toHaveProperty("title");
  });
});

describe("sitemapEntries", () => {
  it("lists every public page once per language, home page first", () => {
    const entries = sitemapEntries();
    expect(entries.map((entry) => entry.url)).toEqual([
      "https://www.snehabandh.org/en",
      "https://www.snehabandh.org/en/about",
      "https://www.snehabandh.org/en/rooms",
      "https://www.snehabandh.org/en/life",
      "https://www.snehabandh.org/en/events",
      "https://www.snehabandh.org/en/enquire",
      "https://www.snehabandh.org/en/visit",
      "https://www.snehabandh.org/en/volunteer",
      "https://www.snehabandh.org/en/faq",
      "https://www.snehabandh.org/en/contact",
      "https://www.snehabandh.org/en/privacy",
    ]);
    expect(entries[0].priority).toBe(1);
  });
});
