import type { Metadata } from "next";
import { EditorialStaticPage } from "@/components/editorial-static-page";
import type { Locale } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "id" ? "Tentang Asakai Media" : "About Asakai Media" };
}

export default async function AboutPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const en = locale === "en";
  return <EditorialStaticPage
    locale={locale}
    eyebrow={en ? "ABOUT US" : "TENTANG KAMI"}
    title={en ? "A home for stories we love." : "Ruang untuk cerita yang kita sukai."}
    description={en
      ? "Asakai Media is an independent digital publication focused on anime, manga, gaming, VTubers, and Japanese pop culture."
      : "Asakai Media adalah publikasi digital independen yang berfokus pada anime, manga, gaming, VTuber, dan budaya pop Jepang."}
    sections={en ? [
      { heading: "Our focus", paragraphs: ["We aim to make stories and perspectives around Japanese pop culture easier to discover and enjoy. Our editorial channels are designed for readers with different interests and levels of familiarity."] },
      { heading: "Our approach", paragraphs: ["We value clear writing, useful context, transparent sourcing, and respect for creators and communities. We distinguish editorial content from sponsored or promotional material."] },
      { heading: "Our publication", paragraphs: ["Asakai Media is being developed in stages. This preview contains sample editorial material; the live publication workflow will be introduced after the content management system is ready."] },
    ] : [
      { heading: "Fokus kami", paragraphs: ["Kami ingin membuat cerita dan perspektif seputar budaya pop Jepang lebih mudah ditemukan dan dinikmati. Kanal editorial dirancang untuk pembaca dengan minat dan tingkat pengetahuan yang beragam."] },
      { heading: "Pendekatan kami", paragraphs: ["Kami mengutamakan tulisan yang jelas, konteks yang berguna, sumber yang transparan, serta penghormatan kepada kreator dan komunitas. Konten editorial dibedakan dari materi sponsor atau promosi."] },
      { heading: "Publikasi kami", paragraphs: ["Asakai Media sedang dikembangkan secara bertahap. Pratinjau ini berisi materi editorial contoh; alur publikasi langsung akan diperkenalkan setelah sistem pengelolaan konten siap."] },
    ]}
  />;
}
