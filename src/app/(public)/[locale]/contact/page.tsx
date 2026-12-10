import type { Metadata } from "next";
import { EditorialStaticPage } from "@/components/editorial-static-page";
import type { Locale } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "id" ? "Kontak Redaksi" : "Contact the Editorial Team" };
}

export default async function ContactPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const en = locale === "en";
  return <EditorialStaticPage
    locale={locale}
    eyebrow={en ? "GET IN TOUCH" : "HUBUNGI KAMI"}
    title={en ? "Let's start a conversation." : "Mari mulai percakapan."}
    description={en
      ? "For editorial feedback, corrections, collaboration proposals, or general enquiries."
      : "Untuk masukan editorial, koreksi, proposal kerja sama, atau pertanyaan umum."}
    notice={en
      ? "Official contact channels have not been published yet. We will add verified contact details before public launch."
      : "Kanal kontak resmi belum dipublikasikan. Kami akan mencantumkan informasi kontak yang telah diverifikasi sebelum peluncuran publik."}
    sections={en ? [
      { heading: "Editorial feedback", paragraphs: ["We welcome constructive feedback about clarity, accuracy, and reader experience. Please include the article title and the relevant passage when the publication contact channel becomes available."] },
      { heading: "Corrections", paragraphs: ["If you notice a factual error, provide the relevant detail and supporting context. Correction requests will be reviewed by the editorial team."] },
      { heading: "Partnerships", paragraphs: ["Promotional and partnership proposals will be reviewed separately from independent editorial decisions."] },
    ] : [
      { heading: "Masukan editorial", paragraphs: ["Kami menerima masukan yang membangun mengenai kejelasan, akurasi, dan pengalaman pembaca. Sertakan judul artikel serta bagian yang dimaksud setelah kanal kontak publik tersedia."] },
      { heading: "Koreksi", paragraphs: ["Jika menemukan kekeliruan faktual, sampaikan informasi terkait beserta konteks pendukung. Permintaan koreksi akan ditinjau oleh tim redaksi."] },
      { heading: "Kerja sama", paragraphs: ["Proposal promosi dan kemitraan akan ditinjau terpisah dari keputusan editorial independen."] },
    ]}
  />;
}
