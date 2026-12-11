import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  const indexingEnabled = process.env.ASAKAI_INDEXING_ENABLED === "true";

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api"],
    },
    ...(indexingEnabled && siteUrl ? { sitemap: siteUrl + "/sitemap.xml" } : {}),
  };
}
