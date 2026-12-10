import { ArticleCard } from "@/components/article-card";
import { PageHeading } from "@/components/page-heading";
import { getPublicArticlesByCategory } from "@/lib/public-content";
import { getCategory, type CategoryId, type Locale } from "@/lib/site";

export async function CategoryPage({
  categoryId,
  locale,
}: {
  categoryId: CategoryId;
  locale: Locale;
}) {
  const category = getCategory(categoryId);
  const results = await getPublicArticlesByCategory(locale, categoryId);

  if (!category) return null;

  return (
    <div className="content-page">
      <div className="container">
        <PageHeading
          eyebrow={locale === "id" ? "KANAL EDITORIAL" : "EDITORIAL CHANNEL"}
          title={category.name[locale]}
          description={category.description[locale]}
        />
        {results.some((article) => article.isSample) && (
          <div className="listing-note">
            {locale === "id"
              ? "Konten yang ditampilkan merupakan contoh editorial untuk pratinjau desain, bukan berita aktual."
              : "The content shown is editorial sample material for design preview, not real-world news."}
          </div>
        )}
        {results.length > 0 ? (
          <div className="article-grid">
            {results.map((article) => <ArticleCard key={article.slug} article={article} locale={locale} />)}
          </div>
        ) : (
          <p className="empty-results">{locale === "id" ? "Belum ada artikel yang diterbitkan dalam kategori ini." : "There are no published articles in this category yet."}</p>
        )}
      </div>
    </div>
  );
}
