import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Compass } from "lucide-react";
import { ArticleCard } from "@/components/article-card";
import type { PublicArticleSummary } from "@/lib/content";
import { categories, type Locale } from "@/lib/site";

const copy = {
  id: {
    eyebrow: "MEDIA UNTUK ANIME & POP CULTURE",
    title: "Cerita dan kabar dari dunia yang kamu sukai.",
    description: "Asakai Media menghadirkan berita, ulasan, dan perspektif tentang anime, manga, gaming, VTuber, serta budaya pop Jepang — dalam Bahasa Indonesia dan English.",
    explore: "Jelajahi topik",
    featured: "PILIHAN EDITORIAL",
    latestKicker: "RUANG EDITORIAL",
    latestTitle: "Jelajahi cerita pilihan.",
    latestDescription: "Ikuti kabar, sudut pandang, ulasan, dan cerita pilihan dari kanal Asakai Media.",
    categoriesKicker: "JELAJAHI MINATMU",
    categoriesTitle: "Dunia yang layak untuk diikuti.",
    categoriesDescription: "Lima kanal utama menjadi rumah bagi berita, ulasan, rekomendasi, dan cerita pilihan Asakai Media.",
    more: "Lihat semua berita",
    note: "Dibangun untuk pembaca yang penasaran.",
    preview: "CONTOH KONTEN — BUKAN BERITA AKTUAL",
  },
  en: {
    eyebrow: "MEDIA FOR ANIME & POP CULTURE",
    title: "Stories and news from the worlds you love.",
    description: "Asakai Media brings news, reviews, and perspectives on anime, manga, gaming, VTubers, and Japanese pop culture — in Indonesian and English.",
    explore: "Explore topics",
    featured: "EDITORIAL SPOTLIGHT",
    latestKicker: "THE EDITORIAL DESK",
    latestTitle: "Explore selected stories.",
    latestDescription: "Follow news, perspectives, reviews, and selected stories from Asakai Media.",
    categoriesKicker: "EXPLORE YOUR INTERESTS",
    categoriesTitle: "Worlds worth following.",
    categoriesDescription: "Five core channels will host news, reviews, recommendations, and selected stories from Asakai Media.",
    more: "Browse all stories",
    note: "Built for curious readers.",
    preview: "SAMPLE CONTENT — NOT REAL NEWS",
  },
} as const;

export function LandingPage({
  locale,
  articles,
}: {
  locale: Locale;
  articles: PublicArticleSummary[];
}) {
  const t = copy[locale];
  const featured = articles.find((article) => article.featured) ?? articles[0];
  const latest = articles.filter((article) => article.slug !== featured?.slug).slice(0, 3);

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <p className="eyebrow"><span className="eyebrow-dot" />{t.eyebrow}</p>
            <h1>{t.title}</h1>
            <p className="hero-copy">{t.description}</p>
            <div className="hero-actions">
              <Link className="button-primary" href={"/" + locale + "/anime"}>
                {t.explore}<ArrowUpRight size={16} />
              </Link>
              <Link className="text-link" href={"/" + locale + "/news"}>
                {t.more}<ArrowRight size={15} />
              </Link>
            </div>
          </div>

          <div className="hero-art">
            <div className="art-orbit" />
            {featured ? (
              <Link className="hero-feature-card" href={"/" + locale + "/article/" + featured.slug}>
                <div className={"hero-feature-visual article-visual-" + featured.categoryId}>
                  {featured.featuredImageUrl ? (
                    <Image className="hero-feature-image" src={featured.featuredImageUrl} alt={featured.featuredImageAlt ?? featured.title} width={720} height={420} unoptimized />
                  ) : <strong>{featured.symbol}</strong>}
                  <span>ASAKAI / FEATURE</span>
                  {featured.isSample && <small>{t.preview}</small>}
                </div>
                <div className="hero-feature-copy">
                  <span>{t.featured}</span>
                  <strong>{featured.title}</strong>
                  <small>{featured.readMinutes} {locale === "id" ? "menit baca" : "min read"}</small>
                </div>
              </Link>
            ) : (
              <div className="hero-feature-empty">{locale === "id" ? "Artikel pilihan segera hadir." : "Featured stories coming soon."}</div>
            )}
          </div>
        </div>
      </section>

      <section className="section section-border" id="latest">
        <div className="container">
          <div className="section-heading section-heading-row">
            <div>
              <p className="section-kicker">{t.latestKicker}</p>
              <h2 className="section-title">{t.latestTitle}</h2>
              <p className="section-description">{t.latestDescription}</p>
            </div>
            <Link className="section-more" href={"/" + locale + "/news"}>{t.more}<ArrowRight size={15} /></Link>
          </div>
          {latest.length > 0 ? (
            <div className="article-grid">
              {latest.map((article) => <ArticleCard key={article.slug} article={article} locale={locale} />)}
            </div>
          ) : (
            <div className="editorial-note">
              <span className="empty-icon"><Compass size={20} /></span>
              <div><strong>{locale === "id" ? "Belum ada artikel terbaru" : "No latest stories yet"}</strong><p>{locale === "id" ? "Artikel yang diterbitkan akan tampil di sini." : "Published stories will appear here."}</p></div>
            </div>
          )}
        </div>
      </section>

      <section className="section" id="categories">
        <div className="container">
          <div className="section-heading">
            <p className="section-kicker">{t.categoriesKicker}</p>
            <h2 className="section-title">{t.categoriesTitle}</h2>
            <p className="section-description">{t.categoriesDescription}</p>
          </div>
          <div className="category-grid">
            {categories.map((category) => (
              <Link className="category-tile" href={"/" + locale + "/" + category.id} key={category.id}>
                <span className="category-number">{category.number} / 05</span>
                <h3>{category.name[locale]}</h3>
                <p>{category.description[locale]}</p>
                <span className="category-arrow"><ArrowUpRight size={15} /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-border" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="editorial-note">
            <span className="empty-icon"><Compass size={20} /></span>
            <div><strong>ASAKAI MEDIA</strong><p>{t.note}</p></div>
            <span className="editorial-note-tag">{featured?.isSample ? t.preview : t.featured}</span>
          </div>
        </div>
      </section>
    </>
  );
}
