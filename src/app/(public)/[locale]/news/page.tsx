import type { Metadata } from "next";
import { NewsListing } from "@/components/news-listing";
import type { Locale } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "id" ? "Berita & Editorial" : "News & Editorial" };
}

export default async function NewsPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return <NewsListing locale={locale} />;
}
