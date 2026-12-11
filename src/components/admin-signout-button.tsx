 "use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, LoaderCircle } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function AdminSignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError("Gagal keluar. Periksa koneksi lalu coba lagi.");
        return;
      }
      router.replace("/admin/login");
      router.refresh();
    } catch {
      setError("Gagal keluar. Periksa koneksi lalu coba lagi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="admin-signout-wrap">
      <button className="admin-signout" type="button" onClick={signOut} disabled={pending}>
        {pending ? <LoaderCircle size={14} /> : <LogOut size={14} />}
        {pending ? "Keluar..." : "Keluar"}
      </button>
      {error ? <span className="admin-signout-error" role="alert">{error}</span> : null}
    </div>
  );
}
