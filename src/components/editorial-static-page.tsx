import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import type { Locale } from "@/lib/site";

type Section = { heading: string; paragraphs: string[] };

export function EditorialStaticPage({
  locale,
  eyebrow,
  title,
  description,
  sections,
  notice,
}: {
  locale: Locale;
  eyebrow: string;
  title: string;
  description: string;
  sections: Section[];
  notice?: string;
}) {
  return (
    <div className="content-page">
      <div className="container narrow-container">
        <PageHeading eyebrow={eyebrow} title={title} description={description} />
        {notice && <div className="listing-note">{notice}</div>}
        <div className="static-content">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </section>
          ))}
        </div>
        <div className="static-page-back">
          <Link className="text-link-dark" href={"/" + locale}>{locale === "id" ? "Kembali ke beranda" : "Back to homepage"}</Link>
        </div>
      </div>
    </div>
  );
}
