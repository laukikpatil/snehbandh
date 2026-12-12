import type { MetadataRoute } from "next";
import { sitemapEntries } from "@/lib/seo";

// www.snehabandh.org/sitemap.xml: every public page, so search engines find them all.
export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries();
}
