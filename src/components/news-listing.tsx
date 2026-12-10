import { ArticleCard } from "@/components/article-card";
import { PageHeading } from "@/components/page-heading";
import { getPublicArticles } from "@/lib/public-content";
import type { Locale } from "@/lib/site";

export async function NewsListing({ locale }: { locale: Locale }) {
  const articles = await getPublicArticles(locale);
  const hasSamples = articles.some((article) => article.isSample);

  return (
    <div className="content-page">
      <div className="container">
        <PageHeading
          eyebrow={locale === "id" ? "SEMUA CERITA" : "ALL STORIES"}
          title={locale === "id" ? "Berita & editorial" : "News & editorial"}
          description={locale === "id"
            ? "Ikuti kabar, sudut pandang, ulasan, dan cerita pilihan dari kanal Asakai Media."
            : "Follow news, perspectives, reviews, and selected stories from Asakai Media."}
        />
        {hasSamples && (
          <div className="listing-note">
            {locale === "id"
              ? "Daftar berikut berisi konten contoh yang diberi label secara terbuka. Berita aktual akan dimasukkan melalui CMS setelah siap."
              : "The list below contains openly labelled sample content. Real news will be added through the CMS when ready."}
          </div>
        )}
        {articles.length > 0 ? (
          <div className="article-grid">
            {articles.map((article) => <ArticleCard key={article.slug} article={article} locale={locale} />)}
          </div>
        ) : (
          <p className="empty-results">{locale === "id" ? "Belum ada artikel yang diterbitkan." : "No articles have been published yet."}</p>
        )}
      </div>
    </div>
  );
}
