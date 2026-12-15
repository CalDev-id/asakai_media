import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { authorizeApiAdmin } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;

  const prisma = getPrismaClient();
  const [postsCount, publishedCount, draftCount, mediaCount, recentPosts] = await Promise.all([
    prisma.post.count({ where: { deletedAt: null } }),
    prisma.postTranslation.count({ where: { status: "PUBLISHED", post: { deletedAt: null } } }),
    prisma.postTranslation.count({ where: { status: "DRAFT", post: { deletedAt: null } } }),
    prisma.mediaAsset.count({ where: { deletedAt: null } }),
    prisma.post.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        updatedAt: true,
        translations: {
          select: { locale: true, title: true, slug: true },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
  ]);

  return NextResponse.json({
    adminName: auth.user.name,
    adminRole: auth.user.role,
    stats: { postsCount, publishedCount, draftCount, mediaCount },
    recentPosts: recentPosts.map((post) => {
      const id = post.translations.find((item) => item.locale === "id");
      const en = post.translations.find((item) => item.locale === "en");
      return {
        id: post.id,
        title: id?.title || en?.title || "Artikel tanpa judul",
        slug: id?.slug || en?.slug || "Belum ada slug",
        updatedAt: post.updatedAt,
      };
    }),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
