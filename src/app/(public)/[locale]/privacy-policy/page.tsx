import type { Metadata } from "next";
import { EditorialStaticPage } from "@/components/editorial-static-page";
import type { Locale } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "id" ? "Kebijakan Privasi" : "Privacy Policy" };
}

export default async function PrivacyPolicyPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const en = locale === "en";
  return <EditorialStaticPage
    locale={locale}
    eyebrow={en ? "YOUR PRIVACY" : "PRIVASI PEMBACA"}
    title={en ? "Privacy matters." : "Privasi adalah hal penting."}
    description={en
      ? "This is an initial policy draft. It must be reviewed against the actual hosting, analytics, cookie, and contact-form configuration before public launch."
      : "Ini adalah draf kebijakan awal. Isinya harus ditinjau berdasarkan konfigurasi hosting, analitik, cookie, dan formulir kontak yang benar-benar digunakan sebelum peluncuran publik."}
    notice={en
      ? "Policy draft — not a final legal notice. The live configuration may collect technical server logs needed for security and operation."
      : "Draf kebijakan — belum merupakan pemberitahuan hukum final. Konfigurasi layanan nantinya dapat mencatat log teknis server yang diperlukan untuk keamanan dan operasional."}
    sections={en ? [
      { heading: "Information and operation", paragraphs: ["The current preview does not provide reader accounts, comments, or paid membership. The final policy will describe the actual data collected by hosting, security, analytics, and contact services after those services are selected."] },
      { heading: "Cookies and similar technologies", paragraphs: ["The use of cookies or local storage must be documented based on the final application configuration. Non-essential analytics or advertising technologies will not be described as active unless they are actually enabled."] },
      { heading: "Data retention and requests", paragraphs: ["Retention periods, access controls, and available privacy requests will be documented after the operational data flows are finalized."] },
      { heading: "Policy updates", paragraphs: ["This page will be updated when the publication introduces new features or changes the way information is processed."] },
    ] : [
      { heading: "Informasi dan operasional", paragraphs: ["Pratinjau saat ini tidak menyediakan akun pembaca, komentar, atau keanggotaan berbayar. Kebijakan final akan menjelaskan data yang benar-benar dikumpulkan oleh hosting, keamanan, analitik, dan layanan kontak setelah seluruh layanan tersebut ditentukan."] },
      { heading: "Cookie dan teknologi serupa", paragraphs: ["Penggunaan cookie atau penyimpanan lokal harus didokumentasikan berdasarkan konfigurasi aplikasi final. Teknologi analitik atau iklan non-esensial tidak akan dinyatakan aktif kecuali memang diaktifkan."] },
      { heading: "Retensi data dan permintaan", paragraphs: ["Jangka waktu penyimpanan, kontrol akses, dan mekanisme permintaan privasi akan dijelaskan setelah alur data operasional ditetapkan."] },
      { heading: "Pembaruan kebijakan", paragraphs: ["Halaman ini akan diperbarui apabila publikasi menambahkan fitur atau mengubah cara informasi diproses."] },
    ]}
  />;
}
