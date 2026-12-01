import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Crawlers may read the homepage and session pages. Session pages carry a
// noindex tag instead of a Disallow here: link-preview bots that obey
// robots.txt (Twitter's) would otherwise stop unfurling invite links.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Pages behind a sign-in only redirect a crawler to /guest.
      disallow: ["/api/", "/games/", "/profile", "/guest", "/login", "/signup"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
