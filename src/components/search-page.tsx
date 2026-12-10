import { Search } from "lucide-react";
import { ArticleCard } from "@/components/article-card";
import { PageHeading } from "@/components/page-heading";
import { searchPublicArticles } from "@/lib/public-content";
import type { Locale } from "@/lib/site";

export async function SearchPage({
  locale,
  query,
}: {
  locale: Locale;
  query: string;
}) {
  const results = await searchPublicArticles(locale, query);

  return (
    <div className="content-page">
      <div className="container">
        <PageHeading
          eyebrow={locale === "id" ? "PENCARIAN" : "SEARCH"}
          title={locale === "id" ? "Temukan cerita." : "Find a story."}
          description={locale === "id"
            ? "Cari topik, kategori, atau judul yang ingin kamu baca."
            : "Search for a topic, category, or title you want to read."}
        />
        <form className="search-form" action={"/" + locale + "/search"} method="get">
          <Search size={18} />
          <input
            className="search-input"
            type="search"
            name="q"
            defaultValue={query}
            placeholder={locale === "id" ? "Cari anime, manga, gaming..." : "Search anime, manga, gaming..."}
            aria-label={locale === "id" ? "Kata kunci pencarian" : "Search query"}
          />
          <button className="search-submit" type="submit">{locale === "id" ? "Cari" : "Search"}</button>
        </form>

        {query ? (
          <>
            <p className="search-result-count">
              {results.length} {locale === "id" ? "hasil untuk" : "results for"} <strong>“{query}”</strong>
            </p>
            {results.length > 0 ? (
              <div className="article-grid">
                {results.map((article) => <ArticleCard key={article.slug} article={article} locale={locale} />)}
              </div>
            ) : (
              <p className="empty-results">{locale === "id" ? "Belum ada konten yang cocok. Coba kata kunci lain." : "No matching content yet. Try another search term."}</p>
            )}
          </>
        ) : (
          <p className="empty-results">{locale === "id" ? "Masukkan kata kunci untuk memulai pencarian." : "Enter a keyword to start searching."}</p>
        )}
      </div>
    </div>
  );
}
