import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Asakai Media — Anime, Gaming & Japanese Pop Culture",
    template: "%s | Asakai Media",
  },
  description:
    "Media digital bilingual yang membahas anime, manga, gaming, VTuber, dan budaya pop Jepang.",
  applicationName: "Asakai Media",
  robots: {
    index: true,
    follow: true,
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
