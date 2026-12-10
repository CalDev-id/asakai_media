 "use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, LoaderCircle, Upload } from "lucide-react";

export function MediaUploadForm() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [altText, setAltText] = useState("");
  const [caption, setCaption] = useState("");
  const [attribution, setAttribution] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || pending) return;

    setPending(true);
    setError("");
    setSuccess("");

    try {
      const form = new FormData();
      form.set("file", file);
      form.set("altText", altText);
      form.set("caption", caption);
      form.set("attribution", attribution);

      const response = await fetch("/api/admin/media", { method: "POST", body: form });
      const result = await response.json() as { error?: string; url?: string };

      if (!response.ok) {
        setError(result.error ?? "Upload gagal.");
        return;
      }

      setSuccess("Gambar berhasil diunggah: " + result.url);
      setFile(null);
      setAltText("");
      setCaption("");
      setAttribution("");
      const input = document.getElementById("media-file") as HTMLInputElement | null;
      if (input) input.value = "";
      router.refresh();
    } catch {
      setError("Tidak dapat menghubungi layanan upload.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="admin-media-upload" onSubmit={handleSubmit}>
      <div className="admin-media-upload-heading">
        <span><ImagePlus size={18} /></span>
        <div><strong>Unggah gambar</strong><small>JPEG, PNG, WebP, atau AVIF · maksimal 5 MB</small></div>
      </div>
      <div className="admin-form-field">
        <label htmlFor="media-file">File gambar</label>
        <input id="media-file" className="admin-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
      </div>
      <div className="admin-form-field">
        <label htmlFor="media-alt">Alt text</label>
        <input id="media-alt" className="admin-input" maxLength={220} value={altText} onChange={(event) => setAltText(event.target.value)} placeholder="Deskripsi gambar untuk aksesibilitas" />
      </div>
      <div className="admin-form-field">
        <label htmlFor="media-caption">Caption</label>
        <input id="media-caption" className="admin-input" maxLength={300} value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Keterangan gambar (opsional)" />
      </div>
      <div className="admin-form-field">
        <label htmlFor="media-attribution">Atribusi / kredit</label>
        <input id="media-attribution" className="admin-input" maxLength={300} value={attribution} onChange={(event) => setAttribution(event.target.value)} placeholder="Sumber atau pemilik hak gambar" />
      </div>
      {error ? <p className="admin-form-error" role="alert">{error}</p> : null}
      {success ? <p className="admin-form-success" role="status">{success}</p> : null}
      <button className="admin-button admin-button-primary" type="submit" disabled={!file || pending}>
        {pending ? <LoaderCircle size={14} className="admin-login-spinner" /> : <Upload size={14} />}
        {pending ? "Mengunggah..." : "Unggah ke Media Library"}
      </button>
    </form>
  );
}
