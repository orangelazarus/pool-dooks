import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// The homepage is the only page a logged-out visitor, and so a crawler, can read.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/home`, changeFrequency: "weekly", priority: 1 }];
}
