import type { MetadataRoute } from "next";
import { getPrismaClient } from "@/lib/prisma";
import { categories, locales } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (process.env.ASAKAI_INDEXING_ENABLED !== "true") return [];

  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configuredUrl) return [];

  let baseUrl: URL;
  try {
    baseUrl = new URL(configuredUrl);
  } catch {
    return [];
  }

  if (baseUrl.protocol !== "https:" || baseUrl.username || baseUrl.password) {
    return [];
  }

  const origin = baseUrl.origin;
  const staticPaths = locales.flatMap((locale) => [
    "/" + locale,
    "/" + locale + "/news",
    "/" + locale + "/about",
    "/" + locale + "/contact",
    "/" + locale + "/privacy-policy",
    "/" + locale + "/editorial-policy",
    ...categories.map((category) => "/" + locale + "/" + category.id),
  ]);

  const prisma = getPrismaClient();
  const articles = await prisma.postTranslation.findMany({
    where: {
      status: "PUBLISHED",
      isSample: false,
      post: { deletedAt: null },
    },
    select: {
      locale: true,
      slug: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" },
    take: 5000,
  });

  const staticEntries: MetadataRoute.Sitemap = staticPaths.map((path) => ({
    url: origin + path,
  }));
  const articleEntries: MetadataRoute.Sitemap = articles.map((article) => ({
    url: origin + "/" + article.locale + "/article/" + encodeURIComponent(article.slug),
    lastModified: article.updatedAt,
  }));

  return [...staticEntries, ...articleEntries];
}
