import { NextResponse } from "next/server";
import {
  getPublicArticles,
  getPublicArticlesByCategory,
  searchPublicArticles,
} from "@/lib/public-content";
import { categories, type CategoryId, type Locale } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizeMediaPath(value: unknown): unknown {
  if (typeof value !== "string") return value;
  return value.replace(/^\/media\/(?=[a-f0-9-]{20,50}\.(?:jpe?g|png|webp|avif)$)/i, "/media/assets/");
}

function normalizeContent(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeContent);
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(record)) {
    output[key] = key === "src" ? normalizeMediaPath(child) : normalizeContent(child);
  }
  return output;
}

function normalizeArticle<T extends { featuredImageUrl?: string; contentJson?: unknown }>(article: T): T {
  return {
    ...article,
    featuredImageUrl: normalizeMediaPath(article.featuredImageUrl) as string | undefined,
    contentJson: normalizeContent(article.contentJson),
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const locale: Locale = url.searchParams.get("locale") === "en" ? "en" : "id";
  const categoryValue = url.searchParams.get("category");
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 100);

  if (categoryValue && !categories.some((category) => category.id === categoryValue)) {
    return NextResponse.json({ error: "Kategori tidak valid." }, { status: 400 });
  }

  try {
    const articles = query
      ? await searchPublicArticles(locale, query)
      : categoryValue
        ? await getPublicArticlesByCategory(locale, categoryValue as CategoryId)
        : await getPublicArticles(locale);

    return NextResponse.json(
      { articles: articles.map(normalizeArticle) },
      { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } },
    );
  } catch (error) {
    console.error("[PUBLIC_ARTICLES_API]", error);
    return NextResponse.json({ error: "Konten belum dapat dimuat." }, { status: 503 });
  }
}
