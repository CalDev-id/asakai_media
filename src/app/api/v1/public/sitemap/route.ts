import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const articles = await getPrismaClient().postTranslation.findMany({
    where: {
      status: "PUBLISHED",
      isSample: false,
      post: { deletedAt: null },
    },
    select: {
      postId: true,
      locale: true,
      slug: true,
      updatedAt: true,
      post: {
        select: {
          category: { select: { key: true } },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 5000,
  });

  return NextResponse.json(
    {
      articles: articles.map((article) => ({
        postId: article.postId,
        locale: article.locale,
        slug: article.slug,
        updatedAt: article.updatedAt,
        categoryKey: article.post.category.key,
      })),
    },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=1800" } },
  );
}
