import Link from "next/link";
import { Search } from "lucide-react";
import type { Locale } from "@/lib/site";

const navigation = {
  id: [
    ["Berita", "news"],
    ["Anime", "anime"],
    ["Manga", "manga"],
    ["Gaming", "gaming"],
    ["VTuber", "vtuber"],
    ["Culture", "culture"],
  ],
  en: [
    ["News", "news"],
    ["Anime", "anime"],
    ["Manga", "manga"],
    ["Gaming", "gaming"],
    ["VTuber", "vtuber"],
    ["Culture", "culture"],
  ],
} as const;

export function SiteHeader({ locale }: { locale: Locale }) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link className="brand" href={"/" + locale} aria-label="Asakai Media home">
          <span className="brand-mark" aria-hidden="true">A</span>
          <span>
            <span className="brand-name">ASAKAI</span>
            <span className="brand-subtitle">MEDIA & CULTURE</span>
          </span>
        </Link>

        <nav className="site-nav" aria-label="Main navigation">
          {navigation[locale].map(([label, path]) => (
            <Link key={path} href={"/" + locale + "/" + path}>
              {label}
            </Link>
          ))}
        </nav>

        <div className="header-tools">
          <Link className="header-search" href={"/" + locale + "/search"} aria-label={locale === "id" ? "Cari artikel" : "Search articles"}>
            <Search size={17} />
          </Link>
          <div className="locale-switch" aria-label="Language">
            <Link href="/id" aria-current={locale === "id" ? "page" : undefined}>ID</Link>
            <Link href="/en" aria-current={locale === "en" ? "page" : undefined}>EN</Link>
          </div>
        </div>
      </div>
    </header>
  );
}
