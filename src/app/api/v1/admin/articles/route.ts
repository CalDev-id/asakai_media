import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { authorizeApiAdmin } from "@/lib/api-auth";
import { saveArticleRecord } from "@/lib/article-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;

  const posts = await getPrismaClient().post.findMany({
    where: { deletedAt: null, translations: { some: { status: "PUBLISHED" } } },
    select: {
      id: true,
      isFeatured: true,
      updatedAt: true,
      category: {
        select: {
          key: true,
          translations: { select: { locale: true, name: true } },
        },
      },
      translations: {
        select: { locale: true, title: true, slug: true, status: true },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });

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
      idTitle: id?.title ?? en?.title ?? "Artikel tanpa judul",
      idSlug: id?.slug ?? en?.slug ?? post.id,
      idStatus: id?.status ?? null,
      enStatus: en?.status ?? null,
      translations: post.translations.map((item) => ({
        locale: item.locale,
        title: item.title,
        slug: item.slug,
        status: item.status,
      })),
    };
  });

  return NextResponse.json(
    { articles },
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
