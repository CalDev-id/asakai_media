import Link from "next/link";
import { Plus, FileText, ExternalLink } from "lucide-react";
import { getPrismaClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function statusLabel(status: string | undefined) {
  if (!status) return "Belum ada";
  if (status === "PUBLISHED") return "Published";
  if (status === "ARCHIVED") return "Archived";
  return "Draft";
}

export default async function AdminArticlesPage() {
  const posts = await getPrismaClient().post.findMany({
    where: { deletedAt: null },
    include: {
      category: { include: { translations: true } },
      translations: true,
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });

  return (
    <>
      <div className="admin-topline">
        <span className="admin-breadcrumb">Workspace / Artikel</span>
        <Link className="admin-button admin-button-primary" href="/admin/articles/new"><Plus size={15} /> Tulis artikel</Link>
      </div>
      <h1 className="admin-title">Artikel</h1>
      <p className="admin-intro">Kelola artikel, terjemahan, status publikasi, dan referensi sumber.</p>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>Artikel</th><th>Kategori</th><th>Indonesia</th><th>English</th><th>Diperbarui</th><th></th></tr>
          </thead>
          <tbody>
            {posts.map((post) => {
              const id = post.translations.find((item) => item.locale === "id");
              const en = post.translations.find((item) => item.locale === "en");
              const categoryId = post.category.translations.find((item) => item.locale === "id");
              return (
                <tr key={post.id}>
                  <td>
                    <Link className="admin-table-title" href={"/admin/articles/" + post.id}>{id?.title || en?.title || "Artikel tanpa judul"}</Link>
                    <span className="admin-table-subtitle">{id?.slug || en?.slug || post.id}</span>
                  </td>
                  <td>{categoryId?.name || post.category.key}</td>
                  <td><span className={"admin-status-pill " + (id?.status === "PUBLISHED" ? "published" : "draft")}>{statusLabel(id?.status)}</span></td>
                  <td><span className={"admin-status-pill " + (en?.status === "PUBLISHED" ? "published" : "draft")}>{statusLabel(en?.status)}</span></td>
                  <td>{post.updatedAt.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}</td>
                  <td><Link className="admin-icon-link" href={"/admin/articles/" + post.id} aria-label="Edit artikel"><ExternalLink size={15} /></Link></td>
                </tr>
              );
            })}
            {posts.length === 0 ? (
              <tr><td colSpan={6} className="admin-table-empty"><FileText size={22} /><strong>Belum ada artikel</strong><span>Mulai dengan membuat artikel pertama Asakai Media.</span></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
