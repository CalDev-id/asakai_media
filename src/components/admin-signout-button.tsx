 "use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, LoaderCircle } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function AdminSignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    if (pending) return;
    setPending(true);
    try {
      await authClient.signOut();
      router.replace("/admin/login");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button className="admin-signout" type="button" onClick={signOut} disabled={pending}>
      {pending ? <LoaderCircle size={14} /> : <LogOut size={14} />}
      {pending ? "Keluar..." : "Keluar"}
    </button>
  );
}
