 "use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { JSONContent } from "@tiptap/core";
import { Check, Globe2, LoaderCircle, Save, Star } from "lucide-react";
import { RichTextEditor } from "@/components/rich-text-editor";
import { saveArticle, type ArticleSaveInput } from "@/app/(admin)/admin/articles/actions";

type Locale = "id" | "en";
type Status = "DRAFT" | "PUBLISHED" | "ARCHIVED";
type Source = { label: string; url: string };

type TranslationForm = {
  title: string;
  slug: string;
  excerpt: string;
  seoTitle: string;
  metaDescription: string;
  status: Status;
  contentJson: JSONContent;
  sourcesText: string;
};

type InitialArticle = {
  id?: string;
  categoryKey: string;
  isFeatured: boolean;
  featuredImageId?: string | null;
  translations: Partial<Record<Locale, TranslationForm>>;
};

const emptyDocument: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

function emptyTranslation(): TranslationForm {
  return {
    title: "",
    slug: "",
    excerpt: "",
    seoTitle: "",
    metaDescription: "",
    status: "DRAFT",
    contentJson: emptyDocument,
    sourcesText: "",
  };
}

function parseSources(value: string): Source[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.indexOf("|");
      if (separator < 0) return null;
      return {
        label: line.slice(0, separator).trim().slice(0, 160),
        url: line.slice(separator + 1).trim(),
      };
    })
    .filter((source): source is Source => Boolean(source?.label && source.url));
}

export function ArticleEditorForm({
  categories,
  initial,
  mediaAssets,
}: {
  categories: { key: string; idName: string; enName: string }[];
  mediaAssets: { id: string; storageKey: string; originalName: string; altText: string | null }[];
  initial?: InitialArticle;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [activeLocale, setActiveLocale] = useState<Locale>("id");
  const [categoryKey, setCategoryKey] = useState(initial?.categoryKey ?? categories[0]?.key ?? "anime");
  const [isFeatured, setIsFeatured] = useState(initial?.isFeatured ?? false);
  const [featuredImageId, setFeaturedImageId] = useState(initial?.featuredImageId ?? "");
  const [translations, setTranslations] = useState<Record<Locale, TranslationForm>>({
    id: { ...emptyTranslation(), ...initial?.translations.id },
    en: { ...emptyTranslation(), ...initial?.translations.en },
  });
  const [error, setError] = useState("");
  const current = translations[activeLocale];

  function updateField<K extends keyof TranslationForm>(field: K, value: TranslationForm[K]) {
    setTranslations((previous) => ({
      ...previous,
      [activeLocale]: { ...previous[activeLocale], [field]: value },
    }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const payload: ArticleSaveInput = {
      id: initial?.id,
      categoryKey: categoryKey as ArticleSaveInput["categoryKey"],
      isFeatured,
      featuredImageId: featuredImageId || null,
      translations: {
        id: { ...translations.id, sources: parseSources(translations.id.sourcesText) } as never,
        en: { ...translations.en, sources: parseSources(translations.en.sourcesText) } as never,
      },
    };

    startTransition(async () => {
      const result = await saveArticle(payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push("/admin/articles/" + result.postId);
      router.refresh();
    });
  }

  return (
    <form className="admin-editor-form" onSubmit={handleSubmit}>
      <div className="admin-editor-toolbarline">
        <div>
          <p className="admin-form-eyebrow">ARTICLE MANAGEMENT</p>
          <h1 className="admin-title">{initial?.id ? "Edit artikel" : "Tulis artikel"}</h1>
          <p className="admin-intro">Kelola satu artikel dalam Bahasa Indonesia dan Inggris.</p>
        </div>
        <div className="admin-editor-actions">
          <Link className="admin-button admin-button-secondary" href="/admin/articles">Batal</Link>
          <button className="admin-button admin-button-primary" type="submit" disabled={pending}>
            {pending ? <LoaderCircle size={15} className="admin-login-spinner" /> : <Save size={15} />}
            {pending ? "Menyimpan..." : "Simpan artikel"}
          </button>
        </div>
      </div>

      <div className="admin-editor-layout">
        <section className="admin-editor-main">
          <div className="admin-panel">
            <div className="admin-locale-tabs" role="tablist" aria-label="Bahasa artikel">
              <button type="button" role="tab" aria-selected={activeLocale === "id"} className={activeLocale === "id" ? "admin-locale-tab active" : "admin-locale-tab"} onClick={() => setActiveLocale("id")}>
                <Globe2 size={14} /> Bahasa Indonesia
              </button>
              <button type="button" role="tab" aria-selected={activeLocale === "en"} className={activeLocale === "en" ? "admin-locale-tab active" : "admin-locale-tab"} onClick={() => setActiveLocale("en")}>
                <Globe2 size={14} /> English
              </button>
            </div>

            <div className="admin-form-field">
              <label htmlFor={"article-title-" + activeLocale}>Judul artikel</label>
              <input id={"article-title-" + activeLocale} className="admin-input admin-input-title" value={current.title} maxLength={220} required={activeLocale === "id"} onChange={(event) => updateField("title", event.target.value)} placeholder={activeLocale === "id" ? "Masukkan judul artikel..." : "Enter article title..."} />
            </div>

            <div className="admin-form-field">
              <label htmlFor={"article-slug-" + activeLocale}>Slug URL <span>Opsional — dibuat otomatis dari judul jika kosong</span></label>
              <input id={"article-slug-" + activeLocale} className="admin-input" value={current.slug} maxLength={220} onChange={(event) => updateField("slug", event.target.value)} placeholder="judul-artikel" />
            </div>

            <div className="admin-form-field">
              <label htmlFor={"article-excerpt-" + activeLocale}>Ringkasan</label>
              <textarea id={"article-excerpt-" + activeLocale} className="admin-input admin-textarea" value={current.excerpt} maxLength={360} onChange={(event) => updateField("excerpt", event.target.value)} rows={3} placeholder="Ringkasan singkat untuk kartu artikel..." />
              <span className="admin-field-hint">{current.excerpt.length}/360 karakter</span>
            </div>

            <div className="admin-form-field">
              <label>Isi artikel</label>
              <RichTextEditor value={current.contentJson} onChange={(value) => updateField("contentJson", value)} placeholder={activeLocale === "id" ? "Mulai menulis isi artikel..." : "Start writing the article..."} />
            </div>

            <div className="admin-form-field">
              <label htmlFor={"article-sources-" + activeLocale}>Referensi dan sumber</label>
              <textarea id={"article-sources-" + activeLocale} className="admin-input admin-textarea" rows={3} value={current.sourcesText} onChange={(event) => updateField("sourcesText", event.target.value)} placeholder={"Nama sumber | https://example.com/artikel\nNama sumber kedua | https://example.com/sumber"} />
              <span className="admin-field-hint">Satu sumber per baris, format: nama sumber | URL HTTP/HTTPS.</span>
            </div>
          </div>
        </section>

        <aside className="admin-editor-aside">
          <div className="admin-panel">
            <h2 className="admin-panel-title">Pengaturan publikasi</h2>
            <div className="admin-form-field">
              <label htmlFor="article-category">Kategori</label>
              <select id="article-category" className="admin-input" value={categoryKey} onChange={(event) => setCategoryKey(event.target.value)}>
                {categories.map((category) => <option key={category.key} value={category.key}>{category.idName} / {category.enName}</option>)}
              </select>
            </div>

            <div className="admin-form-field">
              <label htmlFor={"article-status-" + activeLocale}>Status {activeLocale === "id" ? "Indonesia" : "Inggris"}</label>
              <select id={"article-status-" + activeLocale} className="admin-input" value={current.status} onChange={(event) => updateField("status", event.target.value as Status)}>
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Published</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>

            <div className="admin-form-field admin-featured-image-field">
              <label htmlFor="article-featured-image">Gambar utama</label>
              <select id="article-featured-image" className="admin-input" value={featuredImageId} onChange={(event) => setFeaturedImageId(event.target.value)}>
                <option value="">Tanpa gambar utama</option>
                {mediaAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}
              </select>
              <span className="admin-field-hint">Unggah gambar melalui Media Library terlebih dahulu.</span>
            </div>

            <label className="admin-checkbox-row">
              <input type="checkbox" checked={isFeatured} onChange={(event) => setIsFeatured(event.target.checked)} />
              <span><Star size={15} /> Tampilkan sebagai artikel unggulan</span>
            </label>

            <p className="admin-publish-hint">
              Untuk menerbitkan artikel, lengkapi judul dan ringkasan kedua bahasa serta pilih status Published pada kedua tab.
            </p>
          </div>

          <div className="admin-panel">
            <h2 className="admin-panel-title">SEO — {activeLocale === "id" ? "Indonesia" : "English"}</h2>
            <div className="admin-form-field">
              <label htmlFor={"seo-title-" + activeLocale}>SEO title</label>
              <input id={"seo-title-" + activeLocale} className="admin-input" value={current.seoTitle} maxLength={70} onChange={(event) => updateField("seoTitle", event.target.value)} placeholder="Judul untuk mesin pencari" />
            </div>
            <div className="admin-form-field">
              <label htmlFor={"seo-description-" + activeLocale}>Meta description</label>
              <textarea id={"seo-description-" + activeLocale} className="admin-input admin-textarea" rows={3} value={current.metaDescription} maxLength={180} onChange={(event) => updateField("metaDescription", event.target.value)} placeholder="Deskripsi untuk hasil pencarian" />
            </div>
          </div>
        </aside>
      </div>

      {error ? <p className="admin-form-error" role="alert">{error}</p> : null}
      <div className="admin-editor-bottom-actions">
        <button className="admin-button admin-button-primary" type="submit" disabled={pending}>
          {pending ? <LoaderCircle size={15} className="admin-login-spinner" /> : <Check size={15} />}
          {pending ? "Menyimpan..." : "Simpan artikel"}
        </button>
      </div>
    </form>
  );
}
