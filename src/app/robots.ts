import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // Only the public pages are for search engines; the DMS is private.
    rules: { userAgent: "*", allow: ["/$", "/customer-complaint$"], disallow: "/" },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
