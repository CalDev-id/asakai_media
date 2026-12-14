export const dynamic = "force-dynamic";

import Link from "next/link";
import { ArrowRight, BookOpen, FileImage, FileText, Globe2 } from "lucide-react";
import { requireAdmin } from "@/lib/auth-server";
import { getPrismaClient } from "@/lib/prisma";

export default async function AdminFoundationPage() {
  const { user } = await requireAdmin();
  const prisma = getPrismaClient();

  const [postsCount, publishedCount, draftCount, mediaCount, recentPosts] = await Promise.all([
    prisma.post.count({ where: { deletedAt: null } }),
    prisma.postTranslation.count({ where: { status: "PUBLISHED", post: { deletedAt: null } } }),
    prisma.postTranslation.count({ where: { status: "DRAFT", post: { deletedAt: null } } }),
    prisma.mediaAsset.count({ where: { deletedAt: null } }),
    prisma.post.findMany({
      where: { deletedAt: null },
      include: { translations: true },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
  ]);

  return (
    <>
      <div className="admin-topline">
        <span className="admin-breadcrumb">Workspace / Overview</span>
        <span className="admin-status">{user.role === "SUPER_ADMIN" ? "Super Admin" : "Admin"}</span>
      </div>

      <h1 className="admin-title">Selamat datang, {user.name}.</h1>
      <p className="admin-intro">
        Ringkasan aktivitas editorial Asakai Media. Kelola artikel bilingual dari satu workspace.
      </p>

      <div className="admin-stats-grid">
        <div className="admin-stat-card"><span><BookOpen size={17} /></span><strong>{postsCount}</strong><small>Total artikel</small></div>
        <div className="admin-stat-card"><span><Globe2 size={17} /></span><strong>{publishedCount}</strong><small>Terjemahan terbit</small></div>
        <div className="admin-stat-card"><span><FileText size={17} /></span><strong>{draftCount}</strong><small>Terjemahan draft</small></div>
        <div className="admin-stat-card"><span><FileImage size={17} /></span><strong>{mediaCount}</strong><small>Media tersimpan</small></div>
      </div>

      <section className="admin-recent-section">
        <div className="admin-section-heading">
          <div><p className="admin-form-eyebrow">EDITORIAL WORKFLOW</p><h2>Artikel terbaru</h2></div>
          <Link className="admin-text-link" href="/admin/articles">Lihat semua <ArrowRight size={14} /></Link>
        </div>
        <div className="admin-recent-list">
          {recentPosts.map((post) => {
            const id = post.translations.find((item) => item.locale === "id");
            const en = post.translations.find((item) => item.locale === "en");
            return (
              <Link className="admin-recent-item" href={"/admin/articles/" + post.id} key={post.id}>
                <span><strong>{id?.title || en?.title || "Artikel tanpa judul"}</strong><small>{id?.slug || en?.slug || "Belum ada slug"}</small></span>
                <span className="admin-recent-date">{post.updatedAt.toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}</span>
              </Link>
            );
          })}
          {recentPosts.length === 0 ? (
            <div className="admin-recent-empty">
              <p>Belum ada artikel yang dibuat.</p>
              <Link className="admin-button admin-button-primary" href="/admin/articles/new">Tulis artikel pertama</Link>
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}
