import type { ReactNode } from "react";
import type { Locale } from "@/lib/site";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export function PublicShell({
  children,
  locale,
}: {
  children: ReactNode;
  locale: Locale;
}) {
  return (
    <div className="site-shell" lang={locale}>
      <SiteHeader locale={locale} />
      <main className="site-main">{children}</main>
      <SiteFooter locale={locale} />
    </div>
  );
}
