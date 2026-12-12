import type { MetadataRoute } from "next";
import { siteUrl } from "@/content/site";

// www.snehabandh.org/robots.txt: search engines may visit every page.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
