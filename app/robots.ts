import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Crawlers may read the homepage, each game's page and session pages. Session pages carry a
// noindex tag instead of a Disallow here: link-preview bots that obey
// robots.txt (Twitter's) would otherwise stop unfurling invite links.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Pages behind a sign-in only redirect a crawler to /guest. A game's own
      // page (/games/<game>) is public; its create and library pages aren't.
      disallow: ["/api/", "/games/*/", "/profile", "/guest", "/login", "/signup"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
