import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // Only the public home page is for search engines; the DMS is private.
    rules: { userAgent: "*", allow: "/$", disallow: "/" },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
