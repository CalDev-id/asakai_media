import Link from "next/link";

export default function NotFound() {
  return (
    <main className="not-found">
      <div>
        <p className="section-kicker">404 / PAGE NOT FOUND</p>
        <h1>Halaman tidak ditemukan.</h1>
        <p>Alamat yang kamu buka tidak tersedia di Asakai Media.</p>
        <Link className="button-primary" href="/id">Kembali ke beranda</Link>
      </div>
    </main>
  );
}
