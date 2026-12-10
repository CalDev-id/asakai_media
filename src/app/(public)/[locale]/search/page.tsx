import type { Metadata } from "next";
import { SearchPage } from "@/components/search-page";
import type { Locale } from "@/lib/site";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ q?: string }>;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "id" ? "Cari Artikel" : "Search Articles" };
}

export default async function SearchRoute({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: SearchParams;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  return <SearchPage locale={locale} query={(query.q ?? "").slice(0, 100)} />;
}
