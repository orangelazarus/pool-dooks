/**
 * The public address, for search engines (robots.txt, sitemap, canonical
 * links). A constant rather than NEXT_PUBLIC_APP_URL, which is baked in at
 * build time and builds are made on a laptop where it is localhost.
 */
export const SITE_URL = "https://pooldooks.com";

/** The preview image for links to the site. A page's openGraph replaces the layout's whole, so pages repeat it. */
export const SITE_IMAGE = { url: "/icons/icon-512.png", width: 512, height: 512, alt: "Pool Dooks" };
