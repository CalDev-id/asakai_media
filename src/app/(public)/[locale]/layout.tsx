import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { PublicShell } from "@/components/public-shell";
import type { Locale } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ locale: "id" }, { locale: "en" }];
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== "id" && locale !== "en") notFound();

  return <PublicShell locale={locale as Locale}>{children}</PublicShell>;
}
