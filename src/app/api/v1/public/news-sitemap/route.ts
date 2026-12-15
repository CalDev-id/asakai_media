import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  const cutoff = new Date(now.getTime() - 48 * 60 * 60 * 1000);
  const articles = await getPrismaClient().postTranslation.findMany({
    where: {
      status: "PUBLISHED",
      isSample: false,
      publishedAt: { gte: cutoff, lte: now },
      post: { deletedAt: null, isNews: true },
    },
    select: { locale: true, slug: true, title: true, publishedAt: true },
    orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
    take: 1000,
  });
  return NextResponse.json({ articles }, {
    headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" },
  });
}
