import Image from "next/image";
import { FileImage } from "lucide-react";
import { getPrismaClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AdminMediaPage() {
  const prisma = getPrismaClient();
  const [assets, posts] = await Promise.all([
    prisma.mediaAsset.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { creator: { select: { name: true } } },
    }),
    prisma.post.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        featuredImageId: true,
        translations: {
          where: { locale: "id" },
          select: { title: true, slug: true, contentJson: true },
        },
      },
    }),
  ]);

  const usageFor = (asset: (typeof assets)[number]) => posts
    .filter((post) =>
      post.featuredImageId === asset.id ||
      post.translations.some((translation) => JSON.stringify(translation.contentJson).includes(asset.storageKey)),
    )
    .map((post) => post.translations[0]?.title || post.translations[0]?.slug || post.id);

  return (
    <>
      <div className="admin-topline"><span className="admin-breadcrumb">Workspace / Media Library / Audit</span></div>
      <h1 className="admin-title">Media Library</h1>
      <p className="admin-intro">Inventaris dan audit gambar yang tersimpan di HomeServer. Gambar hanya diunggah melalui form artikel; halaman ini bersifat baca-saja dan tidak menyediakan pemilihan, upload, atau penghapusan media.</p>

      <div className="admin-media-heading">
        <div><p className="admin-form-eyebrow">MEDIA AUDIT · READ ONLY</p><h2>Aset tersimpan <span>{assets.length}</span></h2></div>
      </div>

      {assets.length ? (
        <div className="admin-media-grid">
          {assets.map((asset) => {
            const usedBy = usageFor(asset);
            const active = !asset.deletedAt;
            return (
              <article className="admin-media-card" key={asset.id}>
                <div className="admin-media-preview">
                  {active ? (
                    <Image src={"/media/" + asset.storageKey} alt={asset.altText ?? asset.originalName} width={420} height={260} unoptimized />
                  ) : (
                    <FileImage size={28} aria-label="Media sudah dihapus" />
                  )}
                </div>
                <div className="admin-media-card-body">
                  <strong title={asset.originalName}>{asset.originalName}</strong>
                  <small>{(asset.sizeBytes / 1024).toFixed(0)} KB · {asset.mimeType}</small>
                  <small>Diunggah oleh {asset.creator.name} · {asset.createdAt.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}</small>
                  {asset.altText ? <p>Alt: {asset.altText}</p> : null}
                  {asset.attribution ? <small>Kredit: {asset.attribution}</small> : null}
                  <div className="admin-media-audit-status">
                    <span className={"admin-status-pill " + (active && usedBy.length ? "published" : "")}>
                      {!active ? "Dihapus" : usedBy.length ? "Dipakai artikel" : "Belum dipakai"}
                    </span>
                    {active && usedBy.length ? <small>{usedBy.length} artikel</small> : null}
                  </div>
                  {active && usedBy.length ? (
                    <ul className="admin-media-used-by">
                      {usedBy.slice(0, 4).map((title, index) => <li key={asset.id + "-" + index}>{title}</li>)}
                      {usedBy.length > 4 ? <li>+{usedBy.length - 4} artikel lainnya</li> : null}
                    </ul>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="admin-media-empty"><FileImage size={26} /><strong>Belum ada gambar</strong><span>Gambar akan tercatat di sini setelah diunggah melalui form artikel.</span></div>
      )}
    </>
  );
}
