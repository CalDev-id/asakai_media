"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getPrismaClient } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/auth-server";

const categorySchema = z.object({
  id: z.string().min(1).max(40),
  key: z.enum(["anime", "manga", "gaming", "vtuber", "culture"]),
  idName: z.string().trim().min(1).max(80),
  idDescription: z.string().trim().max(240),
  enName: z.string().trim().min(1).max(80),
  enDescription: z.string().trim().max(240),
});

export async function updateCategory(input: unknown) {
  const admin = await requireSuperAdmin();
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Data kategori tidak valid. Periksa nama dan deskripsi." };

  const data = parsed.data;
  const prisma = getPrismaClient();
  const existing = await prisma.category.findUnique({
    where: { id: data.id },
    select: { id: true, key: true },
  });
  if (!existing || existing.key !== data.key) {
    return { ok: false as const, error: "Kategori tidak ditemukan atau key tidak cocok." };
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
          actorId: admin.user.id,
          action: "category.update",
          entityType: "Category",
          entityId: data.id,
          metadata: { key: data.key, locales: ["id", "en"] },
        },
      });
    });

    for (const path of ["/admin", "/admin/articles", "/id", "/en", "/id/" + data.key, "/en/" + data.key, "/id/news", "/en/news"]) {
      revalidatePath(path);
    }
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error && error.message.includes("Unique constraint")
        ? "Nama kategori bertabrakan dengan data lain."
        : "Kategori gagal diperbarui.",
    };
  }
}
