import type { Metadata } from "next";
import { CategoryPage } from "@/components/category-page";
import type { Locale } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "id" ? "VTuber" : "VTuber" };
}

export default async function VTuberPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return <CategoryPage categoryId="vtuber" locale={locale} />;
}
