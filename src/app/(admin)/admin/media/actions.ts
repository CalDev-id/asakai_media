 "use server";

import { revalidatePath } from "next/cache";
import { getPrismaClient } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/auth-server";

export async function deleteMediaAsset(id: string) {
  // Keep authorization outside the catch so expired sessions retain normal auth behavior.
  const admin = await requireSuperAdmin();
  if (!id || id.length > 40) return { ok: false as const, error: "ID media tidak valid." };

  try {
    const prisma = getPrismaClient();
    const asset = await prisma.mediaAsset.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, storageKey: true },
    });
    if (!asset) return { ok: false as const, error: "Media tidak ditemukan." };

    const posts = await prisma.post.findMany({
      where: { deletedAt: null },
      select: {
        featuredImageId: true,
        translations: { select: { contentJson: true } },
      },
    });

    const inUse = posts.some((post) =>
      post.featuredImageId === id ||
      post.translations.some((translation) => JSON.stringify(translation.contentJson).includes(asset.storageKey)),
    );

    if (inUse) {
      return { ok: false as const, error: "Media masih digunakan oleh artikel. Ganti gambar artikel terlebih dahulu." };
    }

    await prisma.$transaction([
      prisma.mediaAsset.update({ where: { id }, data: { deletedAt: new Date() } }),
      prisma.auditLog.create({
        data: {
          actorId: admin.user.id,
          action: "media.soft_delete",
          entityType: "MediaAsset",
          entityId: id,
        },
      }),
    ]);

    revalidatePath("/admin/media");
    return { ok: true as const };
  } catch (error) {
    console.error("[CMS_DELETE_MEDIA]", error);
    return { ok: false as const, error: "Media gagal dihapus karena kesalahan server. File asli tetap aman." };
  }
}
