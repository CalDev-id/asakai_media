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

function normalizeSummary<T extends { featuredImageUrl?: string }>(article: T): T {
  return {
    ...article,
    featuredImageUrl: normalizeMediaPath(article.featuredImageUrl) as string | undefined,
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const locale: Locale = url.searchParams.get("locale") === "en" ? "en" : "id";
  const categoryValue = url.searchParams.get("category");
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const requestedLimit = Number(url.searchParams.get("limit"));
  const defaultLimit = query ? 20 : 50;
  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
    ? Math.min(50, requestedLimit)
    : defaultLimit;

  if (categoryValue && !categories.some((category) => category.id === categoryValue)) {
    return NextResponse.json({ error: "Kategori tidak valid." }, { status: 400 });
  }

  try {
    const articles = query
      ? await searchPublicArticles(locale, query, limit)
      : categoryValue
        ? await getPublicArticlesByCategory(locale, categoryValue as CategoryId, limit)
        : await getPublicArticles(locale, limit);

    return NextResponse.json(
      { articles: articles.map(normalizeSummary) },
      { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } },
    );
  } catch (error) {
    console.error("[PUBLIC_ARTICLES_API]", error);
    return NextResponse.json({ error: "Konten belum dapat dimuat." }, { status: 503 });
  }
}
