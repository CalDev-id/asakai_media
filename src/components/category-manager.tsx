"use client";

import { useState, type FormEvent } from "react";
import { Check, LoaderCircle, Save } from "lucide-react";
import { updateCategory } from "@/app/(admin)/admin/categories/actions";

type CategoryFormData = {
  id: string;
  key: string;
  number: string;
  idName: string;
  idDescription: string;
  enName: string;
  enDescription: string;
  articleCount: number;
};

export function CategoryManager({ categories }: { categories: CategoryFormData[] }) {
  const [items, setItems] = useState(categories);
  const [pending, setPending] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, { ok: boolean; message: string }>>({});

  function updateField(id: string, field: keyof CategoryFormData, value: string) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, [field]: value } : item));
    setFeedback((current) => ({ ...current, [id]: { ok: false, message: "" } }));
  }

  async function submit(event: FormEvent<HTMLFormElement>, item: CategoryFormData) {
    event.preventDefault();
    if (pending) return;
    setPending(item.id);
    setFeedback((current) => ({ ...current, [item.id]: { ok: false, message: "" } }));
    try {
      const result = await updateCategory({
        id: item.id,
        key: item.key,
        idName: item.idName,
        idDescription: item.idDescription,
        enName: item.enName,
        enDescription: item.enDescription,
      });
      setFeedback((current) => ({
        ...current,
        [item.id]: result.ok
          ? { ok: true, message: "Kategori berhasil disimpan." }
          : { ok: false, message: result.error },
      }));
    } catch {
      setFeedback((current) => ({ ...current, [item.id]: { ok: false, message: "Terjadi kesalahan. Coba lagi." } }));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="admin-category-grid">
      {items.map((item) => {
        const state = feedback[item.id];
        const busy = pending === item.id;
        return (
          <form className="admin-panel admin-category-card" key={item.id} onSubmit={(event) => submit(event, item)}>
            <div className="admin-category-card-heading">
              <span className="admin-category-number">{item.number}</span>
              <div><h2>{item.key}</h2><small>{item.articleCount} artikel · ID key: {item.key}</small></div>
              <span className="admin-category-fixed">Key tetap</span>
            </div>

            <div className="admin-category-fields">
              <div className="admin-form-field">
                <label htmlFor={item.id + "-id-name"}>Nama kategori · Indonesia</label>
                <input id={item.id + "-id-name"} className="admin-input" maxLength={80} required value={item.idName} onChange={(event) => updateField(item.id, "idName", event.target.value)} />
              </div>
              <div className="admin-form-field">
                <label htmlFor={item.id + "-en-name"}>Category name · English</label>
                <input id={item.id + "-en-name"} className="admin-input" maxLength={80} required value={item.enName} onChange={(event) => updateField(item.id, "enName", event.target.value)} />
              </div>
              <div className="admin-form-field">
                <label htmlFor={item.id + "-id-description"}>Deskripsi · Indonesia</label>
                <textarea id={item.id + "-id-description"} className="admin-input admin-category-textarea" maxLength={240} rows={3} value={item.idDescription} onChange={(event) => updateField(item.id, "idDescription", event.target.value)} />
              </div>
              <div className="admin-form-field">
                <label htmlFor={item.id + "-en-description"}>Description · English</label>
                <textarea id={item.id + "-en-description"} className="admin-input admin-category-textarea" maxLength={240} rows={3} value={item.enDescription} onChange={(event) => updateField(item.id, "enDescription", event.target.value)} />
              </div>
            </div>

            <div className="admin-category-card-footer">
              <span className={state?.ok ? "admin-form-success" : "admin-category-feedback"} role="status">{state?.message || ""}</span>
              <button className="admin-button admin-button-primary" type="submit" disabled={busy}>
                {busy ? <LoaderCircle size={14} className="admin-login-spinner" /> : state?.ok ? <Check size={14} /> : <Save size={14} />}
                {busy ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </form>
        );
      })}
    </div>
  );
}
