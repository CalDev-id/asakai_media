import { NextResponse } from "next/server";
import { z } from "zod";
import { getPrismaClient } from "@/lib/prisma";
import { authorizeApiAdmin } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

const categorySchema = z.object({
  id: z.string().min(1).max(40),
  key: z.enum(["anime", "manga", "gaming", "vtuber", "culture"]),
  idName: z.string().trim().min(1).max(80),
  idDescription: z.string().trim().max(240),
  enName: z.string().trim().min(1).max(80),
  enDescription: z.string().trim().max(240),
});

export async function GET(request: Request) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;

  const categories = await getPrismaClient().category.findMany({
    include: {
      translations: true,
      _count: { select: { posts: { where: { deletedAt: null } } } },
    },
    orderBy: { key: "asc" },
  });

  const items = categories.map((category, index) => ({
    id: category.id,
    key: category.key,
    number: String(index + 1).padStart(2, "0"),
    idName: category.translations.find((item) => item.locale === "id")?.name ?? "",
    idDescription: category.translations.find((item) => item.locale === "id")?.description ?? "",
    enName: category.translations.find((item) => item.locale === "en")?.name ?? "",
    enDescription: category.translations.find((item) => item.locale === "en")?.description ?? "",
    articleCount: category._count.posts,
  }));

  return NextResponse.json({ categories: items }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: Request) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;

  const input = await request.json().catch(() => null);
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: "Data kategori tidak valid. Periksa nama dan deskripsi." }, { status: 400 });
  }

  const data = parsed.data;
  const prisma = getPrismaClient();
  const existing = await prisma.category.findUnique({
    where: { id: data.id },
    select: { id: true, key: true },
  });
  if (!existing || existing.key !== data.key) {
    return NextResponse.json({ error: "Kategori tidak ditemukan atau key tidak cocok." }, { status: 404 });
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.categoryTranslation.update({
        where: { categoryId_locale: { categoryId: data.id, locale: "id" } },
        data: { name: data.idName, description: data.idDescription || null },
      });
      await tx.categoryTranslation.update({
        where: { categoryId_locale: { categoryId: data.id, locale: "en" } },
        data: { name: data.enName, description: data.enDescription || null },
      });
      await tx.auditLog.create({
        data: {
          actorId: auth.user.id,
          action: "category.update",
          entityType: "Category",
          entityId: data.id,
          metadata: { key: data.key, locales: ["id", "en"] },
        },
      });
    });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[ADMIN_CATEGORY_UPDATE]", error);
    return NextResponse.json(
      { error: error instanceof Error && error.message.includes("Unique constraint") ? "Nama kategori bertabrakan dengan data lain." : "Kategori gagal diperbarui." },
      { status: 400 },
    );
  }
}
