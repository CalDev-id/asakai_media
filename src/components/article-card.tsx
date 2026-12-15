import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import type { PublicArticleSummary } from "@/lib/content";
import type { Locale } from "@/lib/site";

export function ArticleCard({
  article,
  locale,
}: {
  article: PublicArticleSummary;
  locale: Locale;
}) {
  const previewLabel = locale === "id" ? "Contoh konten" : "Sample content";

  return (
    <article className="article-card">
      <Link className={"article-visual article-visual-" + article.categoryId} href={"/" + locale + "/article/" + article.slug} aria-label={article.title}>
        {article.featuredImageUrl ? (
          <Image className="article-visual-image" src={article.featuredImageUrl} alt={article.featuredImageAlt ?? article.title} width={720} height={420} unoptimized />
        ) : <span className="article-visual-symbol" aria-hidden="true">{article.symbol}</span>}
        <span className="article-visual-kicker">ASAKAI / EDITORIAL</span>
        <span className="article-visual-index">{article.categoryId.toUpperCase()}</span>
      </Link>
      <div className="article-card-content">
        <div className="article-card-meta">
          <span className="category-label">{article.categoryName}</span>
          {article.isSample && <span className="preview-label">{previewLabel}</span>}
        </div>
        <h2 className="article-card-title">
          <Link href={"/" + locale + "/article/" + article.slug}>{article.title}</Link>
        </h2>
        <p className="article-card-excerpt">{article.excerpt}</p>
        <div className="article-card-bottom">
          <span>{article.readMinutes} {locale === "id" ? "menit baca" : "min read"}</span>
          <Link href={"/" + locale + "/article/" + article.slug} aria-label={locale === "id" ? "Baca artikel" : "Read article"}>
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>
    </article>
  );
}
