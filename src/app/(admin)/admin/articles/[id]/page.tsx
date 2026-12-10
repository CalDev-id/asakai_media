import { notFound } from "next/navigation";
import type { JSONContent } from "@tiptap/core";
import { ArticleEditorForm } from "@/components/article-editor-form";
import { DeleteArticleButton } from "@/components/delete-article-button";
import { getPrismaClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = await getPrismaClient().post.findFirst({
    where: { id, deletedAt: null },
    include: {
      category: true,
      translations: true,
    },
  });

  if (!post) notFound();

  const sourcesFor = (value: unknown) => {
    if (!Array.isArray(value)) return "";
    return value.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const record = item as { label?: unknown; url?: unknown };
      if (typeof record.label !== "string" || typeof record.url !== "string") return [];
      return [record.label + " | " + record.url];
    }).join("\n");
  };

  const translations = Object.fromEntries(
    post.translations.map((translation) => [
      translation.locale,
      {
        title: translation.title,
        slug: translation.slug,
        excerpt: translation.excerpt,
        seoTitle: translation.seoTitle ?? "",
        metaDescription: translation.metaDescription ?? "",
        status: translation.status,
        contentJson: translation.contentJson as JSONContent,
        sourcesText: sourcesFor(translation.sources),
      },
    ]),
  );

  const mediaAssets = await getPrismaClient().mediaAsset.findMany({ where: { deletedAt: null }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, storageKey: true, originalName: true, altText: true } });

  return (
    <>
      <div className="admin-edit-delete">
        <DeleteArticleButton id={post.id} />
      </div>
      <ArticleEditorForm
        mediaAssets={mediaAssets}
        categories={await getPrismaClient().category.findMany({
          include: { translations: true },
          orderBy: { key: "asc" },
        }).then((items) => items.map((category) => ({
          key: category.key,
          idName: category.translations.find((item) => item.locale === "id")?.name ?? category.key,
          enName: category.translations.find((item) => item.locale === "en")?.name ?? category.key,
        })))}
        initial={{
          id: post.id,
          categoryKey: post.category.key,
          isFeatured: post.isFeatured,
          featuredImageId: post.featuredImageId,
          translations: translations as never,
        }}
      />
    </>
  );
}
