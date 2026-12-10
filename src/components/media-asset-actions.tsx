 "use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, LoaderCircle, Trash2 } from "lucide-react";
import { deleteMediaAsset } from "@/app/(admin)/admin/media/actions";

export function CopyMediaUrlButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button className="admin-media-copy" type="button" onClick={copy}>
      <Copy size={13} /> {copied ? "Tersalin" : "Salin URL"}
    </button>
  );
}

export function DeleteMediaButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function remove() {
    if (!window.confirm("Hapus media ini dari library? File fisik tetap disimpan untuk pemulihan.")) return;
    setError("");
    startTransition(async () => {
      const result = await deleteMediaAsset(id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="admin-media-delete">
      <button className="admin-media-delete-button" type="button" onClick={remove} disabled={pending}>
        {pending ? <LoaderCircle size={13} className="admin-login-spinner" /> : <Trash2 size={13} />}
        Hapus
      </button>
      {error ? <small role="alert">{error}</small> : null}
    </div>
  );
}
