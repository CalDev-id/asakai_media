import { ArticleEditorForm } from "@/components/article-editor-form";
import { getPrismaClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function NewArticlePage() {
  const prisma = getPrismaClient();
  const categories = await prisma.category.findMany({
    include: { translations: true },
    orderBy: { key: "asc" },
  });

  return (
    <ArticleEditorForm
      categories={categories.map((category) => ({
        key: category.key,
        idName: category.translations.find((item) => item.locale === "id")?.name ?? category.key,
        enName: category.translations.find((item) => item.locale === "en")?.name ?? category.key,
      }))}
    />
  );
}
