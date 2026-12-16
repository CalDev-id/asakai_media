import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { getPrismaClient } from "@/lib/prisma";
import { extractDocumentText, normalizeSlug, sanitizeTiptapDocument } from "@/lib/article-validation";
import { collectMediaReferences, MEDIA_LOCK_NAMESPACE, MEDIA_LOCK_KEY } from "@/lib/media-references";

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
  isNews: z.boolean().optional(),
  featuredImageId: z.string().max(40).nullable().optional(),
  translations: z.object({
    id: translationSchema.optional(),
    en: translationSchema.optional(),
  }),
});

export type ArticleSaveInput = z.input<typeof articleSchema>;

export async function saveArticleRecord(actorId: string, input: unknown) {
  try {
    const parsed = articleSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return {
        ok: false as const,
        error: issue
          ? (issue.path.join(".") || "Data artikel") + ": " + issue.message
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

    // Sanitize and gather image/link references before acquiring the DB lock.
    const prepared = entries.map(entry => {
      const contentJson = sanitizeTiptapDocument(entry.value.contentJson);
      if (extractDocumentText(contentJson).length < 40) {
        throw new Error("Isi artikel minimal 40 karakter agar dapat langsung diterbitkan.");
      }
      return { ...entry, contentJson, mediaKeys: collectMediaReferences(contentJson, entry.value.sources) };
    });
    const mediaKeys = [...new Set(prepared.flatMap(entry => entry.mediaKeys))];

    const post = await prisma.$transaction(async (tx) => {
      // A retention run cannot delete media between validation and publication.
      // Shared locks allow multiple normal publishers at once.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock_shared(${MEDIA_LOCK_NAMESPACE}::int, ${MEDIA_LOCK_KEY}::int)`;
      if (data.featuredImageId) {
        const media = await tx.mediaAsset.findFirst({
          where: { id: data.featuredImageId, deletedAt: null },
          select: { id: true },
        });
        if (!media) throw new Error("Gambar utama tidak ditemukan di Media Library. Upload ulang gambar tersebut.");
      }
      if (mediaKeys.length) {
        const active = await tx.mediaAsset.findMany({
          where: { storageKey: { in: mediaKeys }, deletedAt: null },
          select: { storageKey: true },
        });
        if (active.length !== mediaKeys.length) {
          throw new Error("Gambar di dalam artikel tidak ditemukan di Media Library. Unggah ulang gambar tersebut.");
        }
      }

      let postId = data.id;

      if (postId) {
        const existing = await tx.post.findFirst({
          where: { id: postId, deletedAt: null },
          select: { id: true },
        });
        if (!existing) throw new Error("Artikel tidak ditemukan atau sudah dihapus.");
        await tx.post.update({
          where: { id: postId },
          data: { categoryId: category.id, isFeatured: data.isFeatured, ...(data.isNews === undefined ? {} : { isNews: data.isNews }), featuredImageId: data.featuredImageId || null },
        });
      } else {
        const created = await tx.post.create({
          data: {
            authorId: actorId,
            categoryId: category.id,
            isFeatured: data.isFeatured,
            isNews: data.isNews ?? false,
            featuredImageId: data.featuredImageId || null,
          },
          select: { id: true },
        });
        postId = created.id;
      }

      for (const entry of prepared) {
        const translation = entry.value;
        const slug = normalizeSlug(translation.slug || translation.title) || ("artikel-" + Date.now());
        const contentJson = entry.contentJson;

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
          actorId,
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
    }, { isolationLevel: "ReadCommitted" });

    return { ok: true as const, postId: post.id, categoryKey: data.categoryKey };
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

export async function deleteArticleRecord(actorId: string, id: string) {
  if (!id || id.length > 40) return { ok: false as const, error: "ID artikel tidak valid." };

  const prisma = getPrismaClient();
  const post = await prisma.post.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, category: { select: { key: true } } },
  });
  if (!post) return { ok: false as const, error: "Artikel tidak ditemukan." };

  await prisma.$transaction(async (tx) => {
    // PostTranslation and PostTag rows are removed by their database
    // ON DELETE CASCADE constraints. The featured media asset is retained.
    await tx.post.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "post.delete",
        entityType: "Post",
        entityId: id,
        metadata: {
          categoryKey: post.category.key,
          permanent: true,
        },
      },
    });
  });

  return { ok: true as const, categoryKey: post.category.key };
}
