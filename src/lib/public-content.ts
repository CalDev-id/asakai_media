import { getSamplePublicArticle, getSamplePublicArticles, getSamplePublicArticlesByCategory, searchSamplePublicArticles, type ArticleSection, type ArticleSource, type PublicArticle } from "@/lib/content";
import { getCategory, type CategoryId, type Locale } from "@/lib/site";
import { getPrismaClient } from "@/lib/prisma";

type JsonRecord = Record<string, unknown>;

type DbArticleRow = {
  title: string;
  slug: string;
  excerpt: string;
  seoTitle: string | null;
  metaDescription: string | null;
  contentJson: unknown;
  isSample: boolean;
  sources: unknown;
  post: {
    isFeatured: boolean;
    author: { name: string };
    category: {
      key: string;
      translations: { name: string }[];
    };
    featuredImage: { storageKey: string; altText: string | null } | null;
  };
};

const symbols: Record<CategoryId, string> = {
  anime: "ア",
  manga: "漫",
  gaming: "RPG",
  vtuber: "LIVE",
  culture: "日",
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nodeText(node: unknown): string {
  if (!isRecord(node)) return "";
  if (typeof node.text === "string") return node.text;
  if (!Array.isArray(node.content)) return "";
  return node.content.map(nodeText).filter(Boolean).join("");
}

function extractSections(value: unknown): ArticleSection[] {
  if (!isRecord(value) || !Array.isArray(value.content)) return [];

  const sections: ArticleSection[] = [];
  let current: ArticleSection = { heading: "", paragraphs: [] };

  for (const node of value.content) {
    if (!isRecord(node)) continue;

    if (node.type === "heading") {
      if (current.heading || current.paragraphs.length > 0) sections.push(current);
      current = { heading: nodeText(node), paragraphs: [] };
      continue;
    }

    if (node.type === "paragraph" || node.type === "blockquote") {
      const text = nodeText(node);
      if (text) current.paragraphs.push(text);
    }
  }

  if (current.heading || current.paragraphs.length > 0) sections.push(current);
  return sections;
}

function parseSources(value: unknown): ArticleSource[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.label !== "string" || typeof item.url !== "string") return [];
    if (!item.url.startsWith("https://") && !item.url.startsWith("http://")) return [];
    return [{ label: item.label.slice(0, 160), url: item.url }];
  });
}

function mapDbArticle(row: DbArticleRow, locale: Locale): PublicArticle | null {
  const category = getCategory(row.post.category.key);
  if (!category) return null;

  const sections = extractSections(row.contentJson);
  const wordCount = nodeText(row.contentJson)
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  return {
    slug: row.slug,
    categoryId: category.id,
    categoryName: row.post.category.translations[0]?.name ?? category.name[locale],
    readMinutes: Math.max(1, Math.ceil(wordCount / 200)),
    symbol: symbols[category.id],
    featured: row.post.isFeatured,
    title: row.title,
    excerpt: row.excerpt,
    seoTitle: row.seoTitle ?? undefined,
    metaDescription: row.metaDescription ?? undefined,
    sections,
    contentJson: row.contentJson,
    featuredImageUrl: row.post.featuredImage ? "/media/" + row.post.featuredImage.storageKey : undefined,
    featuredImageAlt: row.post.featuredImage?.altText ?? undefined,
    isSample: row.isSample,
    sources: parseSources(row.sources),
    authorName: row.post.author.name,
  };
}

function includeForLocale(locale: Locale) {
  return {
    post: {
      include: {
        author: { select: { name: true } },
        featuredImage: { select: { storageKey: true, altText: true } },
        category: {
          include: {
            translations: { where: { locale } },
          },
        },
      },
    },
  } as const;
}

export async function getPublicArticles(locale: Locale): Promise<PublicArticle[]> {
  const prisma = getPrismaClient();
  const rows = await prisma.postTranslation.findMany({
    where: {
      locale,
      status: "PUBLISHED",
      post: { deletedAt: null },
    },
    include: includeForLocale(locale),
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    take: 50,
  });

  if (rows.length === 0) return getSamplePublicArticles(locale);

  return rows
    .map((row) => mapDbArticle(row, locale))
    .filter((article): article is PublicArticle => article !== null)
    .sort((a, b) => Number(b.featured) - Number(a.featured));
}

export async function getPublicArticlesByCategory(
  locale: Locale,
  categoryId: CategoryId,
): Promise<PublicArticle[]> {
  const prisma = getPrismaClient();
  const publishedCount = await prisma.postTranslation.count({
    where: {
      locale,
      status: "PUBLISHED",
      post: { deletedAt: null },
    },
  });

  if (publishedCount === 0) return getSamplePublicArticlesByCategory(locale, categoryId);

  const rows = await prisma.postTranslation.findMany({
    where: {
      locale,
      status: "PUBLISHED",
      post: {
        deletedAt: null,
        category: { key: categoryId },
      },
    },
    include: includeForLocale(locale),
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    take: 50,
  });

  return rows
    .map((row) => mapDbArticle(row, locale))
    .filter((article): article is PublicArticle => article !== null);
}

export async function getPublicArticle(locale: Locale, slug: string): Promise<PublicArticle | null> {
  const prisma = getPrismaClient();
  const row = await prisma.postTranslation.findFirst({
    where: {
      locale,
      slug,
      status: "PUBLISHED",
      post: { deletedAt: null },
    },
    include: includeForLocale(locale),
  });

  if (row) return mapDbArticle(row, locale);

  const publishedCount = await prisma.postTranslation.count({
    where: {
      locale,
      status: "PUBLISHED",
      post: { deletedAt: null },
    },
  });

  return publishedCount === 0 ? getSamplePublicArticle(locale, slug) : null;
}

export async function searchPublicArticles(locale: Locale, query: string): Promise<PublicArticle[]> {
  const normalized = query.trim().slice(0, 100);
  if (!normalized) return [];

  const prisma = getPrismaClient();
  const publishedCount = await prisma.postTranslation.count({
    where: {
      locale,
      status: "PUBLISHED",
      post: { deletedAt: null },
    },
  });

  if (publishedCount === 0) return searchSamplePublicArticles(locale, normalized);

  const rows = await prisma.postTranslation.findMany({
    where: {
      locale,
      status: "PUBLISHED",
      post: { deletedAt: null },
      OR: [
        { title: { contains: normalized, mode: "insensitive" } },
        { excerpt: { contains: normalized, mode: "insensitive" } },
      ],
    },
    include: includeForLocale(locale),
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    take: 50,
  });

  return rows
    .map((row) => mapDbArticle(row, locale))
    .filter((article): article is PublicArticle => article !== null);
}

export async function getRelatedPublicArticles(
  locale: Locale,
  currentSlug: string,
  categoryId: CategoryId,
): Promise<PublicArticle[]> {
  const all = await getPublicArticles(locale);
  return all
    .filter((article) => article.slug !== currentSlug)
    .sort((a, b) => Number(b.categoryId === categoryId) - Number(a.categoryId === categoryId))
    .slice(0, 2);
}
