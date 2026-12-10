import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin-login-form";
import { getSuperAdmin } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Login",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function AdminLoginPage() {
  const admin = await getSuperAdmin();
  if (admin) redirect("/admin");

  return (
    <main className="admin-login-page">
      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <Link className="admin-login-back" href="/">
          <ArrowLeft size={14} /> Kembali ke Asakai Media
        </Link>

        <div className="admin-login-brand">
          <span className="admin-login-mark">A</span>
          <span>
            <strong>ASAKAI</strong>
            <small>MEDIA WORKSPACE</small>
          </span>
        </div>

        <div className="admin-login-heading">
          <span className="admin-login-kicker"><ShieldCheck size={13} /> AREA ADMINISTRATOR</span>
          <h1 id="admin-login-title">Selamat datang kembali.</h1>
          <p>Masuk menggunakan akun Super Admin untuk mengelola publikasi Asakai Media.</p>
        </div>

        <AdminLoginForm />

        <p className="admin-login-footnote">
          Akses terbatas. Pendaftaran akun publik tidak tersedia.
        </p>
      </section>
      <p className="admin-login-copyright">ASAKAI MEDIA · EDITORIAL MANAGEMENT</p>
    </main>
  );
}
