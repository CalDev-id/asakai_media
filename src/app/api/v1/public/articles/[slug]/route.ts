import { NextResponse } from "next/server";
import { getPublicArticle, getPublicArticleAlternates, getRelatedPublicArticles } from "@/lib/public-content";
import type { Locale } from "@/lib/site";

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

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const locale: Locale = new URL(request.url).searchParams.get("locale") === "en" ? "en" : "id";

  try {
    const article = await getPublicArticle(locale, slug);
    if (!article) return NextResponse.json({ error: "Artikel tidak ditemukan." }, { status: 404 });
    const [related, alternates] = await Promise.all([
      getRelatedPublicArticles(locale, slug, article.categoryId),
      getPublicArticleAlternates(locale, slug),
    ]);

    return NextResponse.json(
      {
        article: normalizeArticle(article),
        related: related.map((item) => ({
          ...item,
          featuredImageUrl: normalizeMediaPath(item.featuredImageUrl) as string | undefined,
        })),
        alternates,
      },
      { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } },
    );
  } catch (error) {
    console.error("[PUBLIC_ARTICLE_API]", error);
    return NextResponse.json({ error: "Artikel belum dapat dimuat." }, { status: 503 });
  }
}
