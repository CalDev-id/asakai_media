import type { Metadata, Viewport } from "next";
import "./globals.css";

const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const metadataBase = new URL(configuredSiteUrl || "https://asakaimedia.caldev.my.id");
const indexingEnabled = process.env.ASAKAI_INDEXING_ENABLED === "true";

export const metadata: Metadata = {
  metadataBase,
  title: {
    default: "Asakai Media — Anime, Gaming & Japanese Pop Culture",
    template: "%s | Asakai Media",
  },
  description:
    "Media digital bilingual yang membahas anime, manga, gaming, VTuber, dan budaya pop Jepang.",
  applicationName: "Asakai Media",
  robots: {
    index: indexingEnabled,
    follow: indexingEnabled,
    ...(!indexingEnabled ? { noarchive: true } : {}),
  },
};

export const viewport: Viewport = {
  themeColor: "#101522",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
