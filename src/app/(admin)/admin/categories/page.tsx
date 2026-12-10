import { FolderOpen } from "lucide-react";
import { getPrismaClient } from "@/lib/prisma";
import { CategoryManager } from "@/components/category-manager";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const categories = await getPrismaClient().category.findMany({
    include: {
      translations: true,
      _count: { select: { posts: { where: { deletedAt: null } } } },
    },
    orderBy: { key: "asc" },
  });

  const items = categories.map((category, index) => {
    const id = category.translations.find((item) => item.locale === "id");
    const en = category.translations.find((item) => item.locale === "en");
    return {
      id: category.id,
      key: category.key,
      number: String(index + 1).padStart(2, "0"),
      idName: id?.name ?? "",
      idDescription: id?.description ?? "",
      enName: en?.name ?? "",
      enDescription: en?.description ?? "",
      articleCount: category._count.posts,
    };
  });

  return (
    <>
      <div className="admin-topline"><span className="admin-breadcrumb">Workspace / Kategori</span></div>
      <h1 className="admin-title">Kategori</h1>
      <p className="admin-intro">Atur nama dan deskripsi kategori dalam Bahasa Indonesia dan English. Key internal tetap agar URL dan relasi artikel tidak berubah.</p>
      <div className="admin-category-note"><FolderOpen size={16} /><span>V1 mengelola lima kategori utama. Penambahan atau penghapusan kategori belum diaktifkan agar struktur URL dan kategori artikel tetap konsisten.</span></div>
      <CategoryManager categories={items} />
    </>
  );
}
