import { ArticleEditorForm } from "@/components/article-editor-form";
import { getPrismaClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function NewArticlePage() {
  const prisma = getPrismaClient();
  const [categories, mediaAssets] = await Promise.all([prisma.category.findMany({
    include: { translations: true },
    orderBy: { key: "asc" },
  }), prisma.mediaAsset.findMany({ where: { deletedAt: null }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, storageKey: true, originalName: true, altText: true } })]);

  return (
    <ArticleEditorForm
      mediaAssets={mediaAssets}
      categories={categories.map((category) => ({
        key: category.key,
        idName: category.translations.find((item) => item.locale === "id")?.name ?? category.key,
        enName: category.translations.find((item) => item.locale === "en")?.name ?? category.key,
      }))}
    />
  );
}
