import type { Metadata } from "next";
import { EditorialStaticPage } from "@/components/editorial-static-page";
import type { Locale } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "id" ? "Kebijakan Editorial" : "Editorial Policy" };
}

export default async function EditorialPolicyPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const en = locale === "en";
  return <EditorialStaticPage
    locale={locale}
    eyebrow={en ? "EDITORIAL STANDARDS" : "STANDAR REDAKSI"}
    title={en ? "How we work with stories." : "Cara kami mengelola cerita."}
    description={en
      ? "Our editorial principles are designed to support clarity, accuracy, accountability, and reader trust."
      : "Prinsip editorial kami dirancang untuk menjaga kejelasan, akurasi, akuntabilitas, dan kepercayaan pembaca."}
    sections={en ? [
      { heading: "Accuracy and verification", paragraphs: ["Factual claims should be checked against reliable, relevant sources. News, commentary, reviews, and promotional material should be clearly distinguished. Unverified claims should not be presented as established facts."] },
      { heading: "Attribution and sources", paragraphs: ["Information, quotations, and visual materials should be attributed appropriately. The editorial team should retain source details so readers can understand where important claims come from."] },
      { heading: "Corrections and updates", paragraphs: ["Material errors should be corrected transparently. Significant updates should be identified so readers can understand what changed."] },
      { heading: "Independence and disclosure", paragraphs: ["Commercial relationships, sponsorships, gifts, or other relevant conflicts should be disclosed. They must not silently determine independent editorial conclusions."] },
      { heading: "Respect for creators and communities", paragraphs: ["We aim to represent creators, public figures, and fan communities fairly, avoid unnecessary harm, and respect copyright and image rights."] },
    ] : [
      { heading: "Akurasi dan verifikasi", paragraphs: ["Klaim faktual harus diperiksa menggunakan sumber yang relevan dan dapat dipercaya. Berita, opini, ulasan, dan materi promosi harus dibedakan secara jelas. Klaim yang belum terverifikasi tidak boleh disajikan sebagai fakta pasti."] },
      { heading: "Atribusi dan sumber", paragraphs: ["Informasi, kutipan, dan materi visual harus diberi atribusi yang sesuai. Tim redaksi perlu menyimpan detail sumber agar pembaca dapat memahami asal klaim penting."] },
      { heading: "Koreksi dan pembaruan", paragraphs: ["Kesalahan material harus dikoreksi secara transparan. Pembaruan penting perlu diberi penanda agar pembaca memahami perubahan yang dilakukan."] },
      { heading: "Independensi dan pengungkapan", paragraphs: ["Hubungan komersial, sponsor, hadiah, atau potensi konflik kepentingan yang relevan harus diungkapkan. Hal tersebut tidak boleh diam-diam menentukan kesimpulan editorial independen."] },
      { heading: "Menghormati kreator dan komunitas", paragraphs: ["Kami berupaya menyajikan kreator, figur publik, dan komunitas penggemar secara adil, menghindari dampak yang tidak perlu, serta menghormati hak cipta dan hak atas gambar."] },
    ]}
  />;
}
