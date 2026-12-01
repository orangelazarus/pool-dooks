import type { MetadataRoute } from "next";
import { listPlugins } from "@/lib/games/registry";
import { SITE_URL } from "@/lib/site";

// The pages a logged-out visitor, and so a crawler, can read: the homepage and each game's page.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/home`, changeFrequency: "weekly", priority: 1 },
    ...listPlugins().map((p) => ({ url: `${SITE_URL}${p.browsePath}`, changeFrequency: "weekly" as const, priority: 0.8 })),
  ];
}
