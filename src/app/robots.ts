import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/metadata";

/** /robots.txt: everything public may be crawled, and search engines are shown the sitemap. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/account", "/checkout"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
