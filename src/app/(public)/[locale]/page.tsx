import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";
import { getPublicArticles } from "@/lib/public-content";
import type { Locale } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === "id" ? "Anime, Manga, Gaming & Budaya Pop Jepang" : "Anime, Manga, Gaming & Japanese Pop Culture",
    description: locale === "id"
      ? "Berita, ulasan, dan perspektif tentang anime, manga, gaming, VTuber, dan budaya pop Jepang."
      : "News, reviews, and perspectives on anime, manga, gaming, VTubers, and Japanese pop culture.",
  };
}

export default async function LocaleHomePage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const articles = await getPublicArticles(locale);
  return <LandingPage locale={locale} articles={articles} />;
}
