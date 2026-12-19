import { getSamplePublicArticle, getSamplePublicArticles, getSamplePublicArticlesByCategory, searchSamplePublicArticles, type ArticleSection, type ArticleSource, type PublicArticle, type PublicArticleSummary } from "@/lib/content";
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
  publishedAt: Date | null;
  updatedAt: Date;
  post: {
    isFeatured: boolean;
    author: { name: string };
    isNews: boolean;
    category: {
      key: string;
      translations: { name: string }[];
    };
    featuredImage: { storageKey: string; altText: string | null } | null;
    externalImageUrl: string | null;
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
    featuredImageUrl: row.post.featuredImage ? "/media/" + row.post.featuredImage.storageKey : row.post.externalImageUrl ?? undefined,
    featuredImageAlt: row.post.featuredImage?.altText ?? undefined,
    isSample: row.isSample,
    sources: parseSources(row.sources),
    authorName: row.post.author.name,
    isNews: row.post.isNews,
    publishedAt: row.publishedAt?.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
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

type DbArticleSummaryRow = {
  title: string;
  slug: string;
  excerpt: string;
  contentJson: unknown;
  isSample: boolean;
  publishedAt: Date | null;
  updatedAt: Date;
  post: {
    isFeatured: boolean;
    category: {
      key: string;
      translations: { name: string }[];
    };
    featuredImage: { storageKey: string; altText: string | null } | null;
    externalImageUrl: string | null;
  };
};

function summarySelectForLocale(locale: Locale) {
  return {
    title: true,
    slug: true,
    excerpt: true,
    contentJson: true,
    isSample: true,
    publishedAt: true,
    updatedAt: true,
    post: {
      select: {
        isFeatured: true,
        externalImageUrl: true,
        category: {
          select: {
            key: true,
            translations: { where: { locale }, select: { name: true } },
          },
        },
        featuredImage: { select: { storageKey: true, altText: true } },
      },
    },
  } as const;
}

function mapDbArticleSummary(row: DbArticleSummaryRow, locale: Locale): PublicArticleSummary | null {
  const category = getCategory(row.post.category.key);
  if (!category) return null;

  const wordCount = nodeText(row.contentJson).trim().split(/\s+/).filter(Boolean).length;
  return {
    slug: row.slug,
    categoryId: category.id,
    categoryName: row.post.category.translations[0]?.name ?? category.name[locale],
    readMinutes: Math.max(1, Math.ceil(wordCount / 200)),
    symbol: symbols[category.id],
    featured: row.post.isFeatured,
    title: row.title,
    excerpt: row.excerpt,
    featuredImageUrl: row.post.featuredImage ? "/media/" + row.post.featuredImage.storageKey : row.post.externalImageUrl ?? undefined,
    featuredImageAlt: row.post.featuredImage?.altText ?? undefined,
    isSample: row.isSample,
    publishedAt: row.publishedAt?.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toPublicArticleSummary(article: PublicArticle): PublicArticleSummary {
  return {
    slug: article.slug,
    categoryId: article.categoryId,
    categoryName: article.categoryName,
    readMinutes: article.readMinutes,
    symbol: article.symbol,
    featured: article.featured,
    title: article.title,
    excerpt: article.excerpt,
    featuredImageUrl: article.featuredImageUrl,
    featuredImageAlt: article.featuredImageAlt,
    isSample: article.isSample,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
  };
}

export async function getPublicArticles(locale: Locale, limit = 50): Promise<PublicArticleSummary[]> {
  const prisma = getPrismaClient();
  const rows = await prisma.postTranslation.findMany({
    where: {
      locale,
      status: "PUBLISHED",
      post: { deletedAt: null },
    },
    select: summarySelectForLocale(locale),
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    take: Math.max(1, Math.min(50, Math.floor(limit))),
  });

  if (rows.length === 0) {
    return getSamplePublicArticles(locale)
      .slice(0, limit)
      .map(toPublicArticleSummary);
  }

  return rows
    .map((row) => mapDbArticleSummary(row, locale))
    .filter((article): article is PublicArticleSummary => article !== null)
    .sort((a, b) => Number(b.featured) - Number(a.featured));
}

export async function getPublicArticlesByCategory(
  locale: Locale,
  categoryId: CategoryId,
  limit = 50,
): Promise<PublicArticleSummary[]> {
  const prisma = getPrismaClient();
  const rows = await prisma.postTranslation.findMany({
    where: {
      locale,
      status: "PUBLISHED",
      post: {
        deletedAt: null,
        category: { key: categoryId },
      },
    },
    select: summarySelectForLocale(locale),
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    take: Math.max(1, Math.min(50, Math.floor(limit))),
  });

  if (rows.length === 0) {
    const publishedCount = await prisma.postTranslation.count({
      where: { locale, status: "PUBLISHED", post: { deletedAt: null } },
    });
    return publishedCount === 0
      ? getSamplePublicArticlesByCategory(locale, categoryId).slice(0, limit).map(toPublicArticleSummary)
      : [];
  }

  return rows
    .map((row) => mapDbArticleSummary(row, locale))
    .filter((article): article is PublicArticleSummary => article !== null);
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

export async function searchPublicArticles(
  locale: Locale,
  query: string,
  limit = 20,
): Promise<PublicArticleSummary[]> {
  const normalized = query.trim().slice(0, 100);
  if (!normalized) return [];

  const prisma = getPrismaClient();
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
    select: summarySelectForLocale(locale),
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    take: Math.max(1, Math.min(50, Math.floor(limit))),
  });

  if (rows.length > 0) {
    return rows
      .map((row) => mapDbArticleSummary(row, locale))
      .filter((article): article is PublicArticleSummary => article !== null);
  }

  const publishedCount = await prisma.postTranslation.count({
    where: { locale, status: "PUBLISHED", post: { deletedAt: null } },
  });
  return publishedCount === 0
    ? searchSamplePublicArticles(locale, normalized).slice(0, limit).map(toPublicArticleSummary)
    : [];
}

export async function getPublicArticleAlternates(
  locale: Locale,
  slug: string,
): Promise<Partial<Record<Locale, string>>> {
  const prisma = getPrismaClient();
  const current = await prisma.postTranslation.findFirst({
    where: {
      locale,
      slug,
      status: "PUBLISHED",
      isSample: false,
      post: { deletedAt: null },
    },
    select: { postId: true },
  });

  if (!current) return {};

  const translations = await prisma.postTranslation.findMany({
    where: {
      postId: current.postId,
      status: "PUBLISHED",
      isSample: false,
      post: { deletedAt: null },
    },
    select: { locale: true, slug: true },
  });

  return Object.fromEntries(translations.map((translation) => [
    translation.locale,
    "https://asakai.id/media/" + translation.locale + "/article/" + encodeURIComponent(translation.slug) + "/",
  ])) as Partial<Record<Locale, string>>;
}

export async function getRelatedPublicArticles(
  locale: Locale,
  currentSlug: string,
  categoryId: CategoryId,
): Promise<PublicArticleSummary[]> {
  const prisma = getPrismaClient();
  const baseWhere = {
    locale,
    status: "PUBLISHED" as const,
    slug: { not: currentSlug },
  };

  const sameCategoryRows = await prisma.postTranslation.findMany({
    where: { ...baseWhere, post: { deletedAt: null, category: { key: categoryId } } },
    select: summarySelectForLocale(locale),
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    take: 2,
  });
  const sameCategory = sameCategoryRows
    .map((row) => mapDbArticleSummary(row, locale))
    .filter((article): article is PublicArticleSummary => article !== null);

  if (sameCategory.length >= 2) return sameCategory.slice(0, 2);

  const otherRows = await prisma.postTranslation.findMany({
    where: { ...baseWhere, post: { deletedAt: null, category: { key: { not: categoryId } } } },
    select: summarySelectForLocale(locale),
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    take: 2 - sameCategory.length,
  });
  const other = otherRows
    .map((row) => mapDbArticleSummary(row, locale))
    .filter((article): article is PublicArticleSummary => article !== null);

  if (sameCategory.length + other.length > 0) return [...sameCategory, ...other].slice(0, 2);

  const samples = getSamplePublicArticles(locale);
  return samples
    .filter((article) => article.slug !== currentSlug)
    .sort((a, b) => Number(b.categoryId === categoryId) - Number(a.categoryId === categoryId))
    .slice(0, 2)
    .map(toPublicArticleSummary);
}
