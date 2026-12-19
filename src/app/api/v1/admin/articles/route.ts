import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { authorizeApiAdmin } from "@/lib/api-auth";
import { saveArticleRecord } from "@/lib/article-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;

  const params = new URL(request.url).searchParams;
  const pageSize = [10, 25, 50, 100].includes(Number(params.get("pageSize"))) ? Number(params.get("pageSize")) : 100;
  const requestedPage = Math.max(1, Math.min(100000, Math.floor(Number(params.get("page")) || 1)));
  const query = (params.get("q") || "").trim().slice(0, 100);
  const category = params.get("category") || "";
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  const sort = params.get("sort") === "oldest" ? "asc" as const : "desc" as const;

  const day = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(value + "T00:00:00+07:00");
    return Number.isFinite(date.getTime()) && new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10) === value ? date : null;
  };
  const start = from ? day(from) : null;
  const end = to ? day(to) : null;
  if ((from && !start) || (to && !end) || (start && end && start > end)) {
    return NextResponse.json({ error: "Rentang tanggal tidak valid." }, { status: 400 });
  }

  // Prefer the Indonesian published translation; use English when Indonesian is not published.
  // The same publication timestamp drives ordering, filtering and the displayed date.
  const where = {
    status: "PUBLISHED" as const,
    OR: [
      { locale: "id" as const },
      { locale: "en" as const, post: { translations: { none: { locale: "id" as const, status: "PUBLISHED" as const } } } },
    ],
    ...((start || end) ? { publishedAt: {
      ...(start ? { gte: start } : {}),
      ...(end ? { lt: new Date(end.getTime() + 86400000) } : {}),
    } } : {}),
    post: {
      deletedAt: null,
      ...(category ? { category: { key: category } } : {}),
      ...(query ? { translations: { some: { status: "PUBLISHED" as const, title: { contains: query, mode: "insensitive" as const } } } } : {}),
    },
  };
  const prisma = getPrismaClient();
  const total = await prisma.postTranslation.count({ where });
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
  const rows = await prisma.postTranslation.findMany({
    where,
    select: {
      publishedAt: true,
      post: { select: {
        id: true, isFeatured: true, updatedAt: true,
        category: { select: { key: true, translations: { select: { locale: true, name: true } } } },
        translations: { select: { locale: true, title: true, slug: true, status: true, publishedAt: true } },
        featuredImage: { select: { storageKey: true } },
        externalImageUrl: true,
      } },
    },
    orderBy: [{ publishedAt: { sort, nulls: "last" } }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  const posts = rows.map(row => ({ ...row.post, publishedAt: row.publishedAt }));
  const articles = posts.map((post) => {
    const id = post.translations.find((item) => item.locale === "id");
    const en = post.translations.find((item) => item.locale === "en");
    const categoryId = post.category.translations.find((item) => item.locale === "id");
    return {
      id: post.id,
      categoryKey: post.category.key,
      categoryName: categoryId?.name ?? post.category.key,
      isFeatured: post.isFeatured,
      updatedAt: post.updatedAt,
      publishedAt: post.publishedAt,
      featuredImageUrl: post.featuredImage ? "/media/assets/" + post.featuredImage.storageKey : post.externalImageUrl,
      idTitle: id?.title ?? en?.title ?? "Artikel tanpa judul",
      idSlug: id?.slug ?? en?.slug ?? post.id,
      idStatus: id?.status ?? null,
      enStatus: en?.status ?? null,
      translations: post.translations.map((item) => ({
        locale: item.locale,
        title: item.title,
        slug: item.slug,
        status: item.status,
        publishedAt: item.publishedAt,
      })),
    };
  });

  return NextResponse.json(
    { articles, total, page, pageSize },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;

  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object") {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  const result = await saveArticleRecord(auth.user.id, input);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  return NextResponse.json(
    { ok: true, postId: result.postId },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
