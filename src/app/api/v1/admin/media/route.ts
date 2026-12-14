import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { authorizeApiAdmin } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;

  const prisma = getPrismaClient();
  const [assets, posts] = await Promise.all([
    prisma.mediaAsset.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { creator: { select: { name: true } } },
    }),
    prisma.post.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        featuredImageId: true,
        translations: {
          where: { locale: "id" },
          select: { title: true, slug: true, contentJson: true },
        },
      },
    }),
  ]);

  const items = assets.map((asset) => {
    const usedBy = posts
      .filter((post) =>
        post.featuredImageId === asset.id ||
        post.translations.some((translation) => JSON.stringify(translation.contentJson).includes(asset.storageKey)),
      )
      .map((post) => post.translations[0]?.title || post.translations[0]?.slug || post.id);

    return {
      id: asset.id,
      storageKey: asset.storageKey,
      originalName: asset.originalName,
      mimeType: asset.mimeType,
      sizeBytes: asset.sizeBytes,
      altText: asset.altText,
      caption: asset.caption,
      attribution: asset.attribution,
      createdAt: asset.createdAt,
      deletedAt: asset.deletedAt,
      creatorName: asset.creator.name,
      url: "/media/assets/" + asset.storageKey,
      usedBy,
    };
  });

  return NextResponse.json(
    { assets: items },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export { POST } from "@/app/api/admin/media/route";
