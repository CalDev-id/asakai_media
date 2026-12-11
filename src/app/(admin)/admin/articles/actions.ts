 "use server";

import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getPrismaClient } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/auth-server";
import { extractDocumentText, normalizeSlug, sanitizeTiptapDocument } from "@/lib/article-validation";

const sourceSchema = z.object({
  label: z.string().trim().min(1).max(160),
  url: z.string().trim().url().max(2048).refine((value) => /^https?:\/\//i.test(value), "URL sumber harus HTTP atau HTTPS."),
});

const translationSchema = z.object({
  title: z.string().trim().max(220).default(""),
  slug: z.string().trim().max(220).default(""),
  excerpt: z.string().trim().max(360).default(""),
  seoTitle: z.string().trim().max(70).default(""),
  metaDescription: z.string().trim().max(180).default(""),
  contentJson: z.unknown(),
  sources: z.array(sourceSchema).max(20).default([]),
});

const articleSchema = z.object({
  id: z.string().min(10).max(40).optional(),
  categoryKey: z.enum(["anime", "manga", "gaming", "vtuber", "culture"]),
  isFeatured: z.boolean().default(false),
  featuredImageId: z.string().max(40).nullable().optional(),
  translations: z.object({
    id: translationSchema.optional(),
    en: translationSchema.optional(),
  }),
});

export type ArticleSaveInput = z.input<typeof articleSchema>;

function refreshArticlePaths(categoryKey: string) {
  for (const path of [
    "/admin",
    "/admin/articles",
    "/id",
    "/en",
    "/id/news",
    "/en/news",
    "/id/" + categoryKey,
    "/en/" + categoryKey,
  ]) {
    revalidatePath(path);
  }
}

export async function saveArticle(input: ArticleSaveInput) {
  // Keep auth outside the catch so an expired session still redirects to login.
  const admin = await requireSuperAdmin();

  try {
    const parsed = articleSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return {
        ok: false as const,
        error: issue
          ? `${issue.path.join(".") || "Data artikel"}: ${issue.message}`
          : "Data artikel tidak valid. Periksa kembali kolom yang wajib diisi.",
      };
    }

    const data = parsed.data;
    const entries = (["id", "en"] as const)
      .map((locale) => ({ locale, value: data.translations[locale] }))
      .filter((entry): entry is { locale: "id" | "en"; value: z.infer<typeof translationSchema> } => Boolean(entry.value?.title?.trim()));

    const idTranslation = data.translations.id;
    if (!data.id && !data.featuredImageId) {
      return { ok: false as const, error: "Unggah gambar utama baru sebelum menerbitkan artikel." };
    }
    if (!idTranslation?.title?.trim() || !idTranslation.excerpt?.trim()) {
      return { ok: false as const, error: "Judul dan ringkasan Bahasa Indonesia wajib diisi sebelum artikel diterbitkan." };
    }
    if (data.translations.en?.title?.trim() && !data.translations.en.excerpt?.trim()) {
      return { ok: false as const, error: "Jika mengisi versi English, ringkasannya juga wajib diisi." };
    }

    const prisma = getPrismaClient();
    const category = await prisma.category.findUnique({ where: { key: data.categoryKey } });
    if (!category) return { ok: false as const, error: "Kategori tidak ditemukan. Muat ulang halaman dan pilih kategori yang tersedia." };

    if (data.featuredImageId) {
      const media = await prisma.mediaAsset.findFirst({
        where: { id: data.featuredImageId, deletedAt: null },
        select: { id: true },
      });
      if (!media) return { ok: false as const, error: "Gambar utama tidak ditemukan di Media Library. Upload ulang gambar tersebut." };
    }

    const post = await prisma.$transaction(async (tx) => {
      let postId = data.id;

      if (postId) {
        const existing = await tx.post.findFirst({
          where: { id: postId, deletedAt: null },
          select: { id: true },
        });
        if (!existing) throw new Error("Artikel tidak ditemukan atau sudah dihapus.");
        await tx.post.update({
          where: { id: postId },
          data: { categoryId: category.id, isFeatured: data.isFeatured, featuredImageId: data.featuredImageId || null },
        });
      } else {
        const created = await tx.post.create({
          data: {
            authorId: admin.user.id,
            categoryId: category.id,
            isFeatured: data.isFeatured,
            featuredImageId: data.featuredImageId || null,
          },
          select: { id: true },
        });
        postId = created.id;
      }

      for (const entry of entries) {
        const translation = entry.value;
        const slug = normalizeSlug(translation.slug || translation.title) || ("artikel-" + Date.now());
        const contentJson = sanitizeTiptapDocument(translation.contentJson);
        const textContent = extractDocumentText(contentJson);

        if (textContent.length < 40) {
          throw new Error("Isi artikel minimal 40 karakter agar dapat langsung diterbitkan.");
        }

        const existingTranslation = await tx.postTranslation.findUnique({
          where: { postId_locale: { postId, locale: entry.locale } },
          select: { publishedAt: true },
        });
        const publishedAt = existingTranslation?.publishedAt ?? new Date();

        await tx.postTranslation.upsert({
          where: { postId_locale: { postId, locale: entry.locale } },
          create: {
            postId,
            locale: entry.locale,
            title: translation.title,
            slug,
            excerpt: translation.excerpt,
            contentJson: contentJson as Prisma.InputJsonValue,
            seoTitle: translation.seoTitle || null,
            metaDescription: translation.metaDescription || null,
            status: "PUBLISHED",
            isSample: false,
            sources: translation.sources as Prisma.InputJsonValue,
            publishedAt,
          },
          update: {
            title: translation.title,
            slug,
            excerpt: translation.excerpt,
            contentJson: contentJson as Prisma.InputJsonValue,
            seoTitle: translation.seoTitle || null,
            metaDescription: translation.metaDescription || null,
            status: "PUBLISHED",
            isSample: false,
            sources: translation.sources as Prisma.InputJsonValue,
            publishedAt,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: admin.user.id,
          action: data.id ? "post.update" : "post.create",
          entityType: "Post",
          entityId: postId,
          metadata: {
            categoryKey: data.categoryKey,
            locales: entries.map((entry) => entry.locale),
            featured: data.isFeatured,
          },
        },
      });

      return { id: postId };
    });

    refreshArticlePaths(data.categoryKey);
    return { ok: true as const, postId: post.id };
  } catch (error) {
    console.error("[CMS_SAVE_ARTICLE]", error);
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return { ok: false as const, error: "Slug sudah digunakan. Ubah kolom Slug URL, lalu terbitkan kembali." };
      }
      if (error.code === "P2003") {
        return { ok: false as const, error: "Relasi kategori atau gambar tidak valid. Pilih ulang kategori dan gambar utama." };
      }
    }
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Artikel gagal disimpan karena kesalahan server.",
    };
  }
}

export async function deleteArticle(id: string) {
  const admin = await requireSuperAdmin();
  if (!id || id.length > 40) return { ok: false as const, error: "ID artikel tidak valid." };

  const prisma = getPrismaClient();
  const post = await prisma.post.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, category: { select: { key: true } } },
  });
  if (!post) return { ok: false as const, error: "Artikel tidak ditemukan." };

  await prisma.$transaction([
    prisma.post.update({
      where: { id },
      data: { deletedAt: new Date() },
    }),
    prisma.auditLog.create({
      data: {
        actorId: admin.user.id,
        action: "post.soft_delete",
        entityType: "Post",
        entityId: id,
      },
    }),
  ]);

  refreshArticlePaths(post.category.key);
  return { ok: true as const };
}
