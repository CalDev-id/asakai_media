import Link from "next/link";
import type { Locale } from "@/lib/site";

export function SiteFooter({ locale }: { locale: Locale }) {
  const isEnglish = locale === "en";
  const links = [
    ["about", isEnglish ? "About" : "Tentang"],
    ["contact", isEnglish ? "Contact" : "Kontak"],
    ["editorial-policy", isEnglish ? "Editorial policy" : "Kebijakan editorial"],
    ["privacy-policy", isEnglish ? "Privacy" : "Privasi"],
  ];

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <p className="footer-copy">
            <strong>ASAKAI MEDIA</strong><br />
            {isEnglish
              ? "Stories and perspectives from anime and Japanese pop culture."
              : "Cerita dan perspektif dari anime dan budaya pop Jepang."}
          </p>
        </div>
        <nav className="footer-links" aria-label="Footer navigation">
          {links.map(([path, label]) => (
            <Link href={"/" + locale + "/" + path} key={path}>{label}</Link>
          ))}
        </nav>
        <div className="footer-note">
          © {new Date().getFullYear()} Asakai Media
        </div>
      </div>
    </footer>
  );
}
