import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { authorizeApiAdmin } from "@/lib/api-auth";
import { deleteArticleRecord } from "@/lib/article-service";

export const dynamic = "force-dynamic";

function normalizeMediaSrc(value: unknown): unknown {
  if (typeof value !== "string" || !value.startsWith("/media/") || value.startsWith("/media/assets/")) return value;
  const key = value.slice("/media/".length);
  if (!/^[a-f0-9-]{20,50}\.(?:jpe?g|png|webp|avif)$/i.test(key)) return value;
  return "/media/assets/" + key;
}

function normalizeContent(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeContent);
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(record)) {
    output[key] = key === "src" ? normalizeMediaSrc(child) : normalizeContent(child);
  }
  return output;
}

function sourcesText(value: unknown) {
  if (!Array.isArray(value)) return "";
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as { label?: unknown; url?: unknown };
    if (typeof record.label !== "string" || typeof record.url !== "string") return [];
    return [record.label + " | " + record.url];
  }).join("\n");
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;

  const { id } = await params;
  const prisma = getPrismaClient();
  const [post, categories] = await Promise.all([
    prisma.post.findFirst({
      where: { id, deletedAt: null },
      include: {
        category: true,
        translations: true,
        featuredImage: { select: { storageKey: true, originalName: true } },
      },
    }),
    prisma.category.findMany({
      include: { translations: true },
      orderBy: { key: "asc" },
    }),
  ]);

  if (!post) return NextResponse.json({ error: "Artikel tidak ditemukan." }, { status: 404 });

  const categoryItems = categories.map((category, index) => ({
    key: category.key,
    idName: category.translations.find((item) => item.locale === "id")?.name ?? category.key,
    enName: category.translations.find((item) => item.locale === "en")?.name ?? category.key,
    number: String(index + 1).padStart(2, "0"),
  }));

  const translations = Object.fromEntries(post.translations.map((translation) => [
    translation.locale,
    {
      title: translation.title,
      slug: translation.slug,
      excerpt: translation.excerpt,
      seoTitle: translation.seoTitle ?? "",
      metaDescription: translation.metaDescription ?? "",
      status: translation.status,
      contentJson: normalizeContent(translation.contentJson),
      sourcesText: sourcesText(translation.sources),
    },
  ]));

  return NextResponse.json(
    {
      initial: {
        id: post.id,
        categoryKey: post.category.key,
        isFeatured: post.isFeatured,
        isNews: post.isNews,
        featuredImageId: post.featuredImageId,
        featuredImage: post.featuredImage ? {
          url: "/media/assets/" + post.featuredImage.storageKey,
          originalName: post.featuredImage.originalName,
        } : post.externalImageUrl ? { url: post.externalImageUrl, originalName: "Gambar dari sumber" } : null,
        translations,
      },
      categories: categoryItems,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;

  const { id } = await params;
  const result = await deleteArticleRecord(auth.user.id, id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
