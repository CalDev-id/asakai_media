import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleDetail } from "@/components/article-detail";
import { getPublicArticle, getRelatedPublicArticles } from "@/lib/public-content";
import type { Locale } from "@/lib/site";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ locale: Locale; slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const article = await getPublicArticle(locale, slug);
  if (!article) return { title: locale === "id" ? "Artikel tidak ditemukan" : "Article not found" };
  const title = article.seoTitle || article.title;
  const description = article.metaDescription || article.excerpt;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      images: article.featuredImageUrl ? [{ url: article.featuredImageUrl, alt: article.featuredImageAlt ?? article.title }] : [],
    },
    twitter: {
      card: article.featuredImageUrl ? "summary_large_image" : "summary",
      title,
      description,
    },
  };
}

export default async function ArticlePage({ params }: PageProps) {
  const { locale, slug } = await params;
  const article = await getPublicArticle(locale, slug);
  if (!article) notFound();
  const related = await getRelatedPublicArticles(locale, slug, article.categoryId);
  return <ArticleDetail article={article} related={related} locale={locale} />;
}
