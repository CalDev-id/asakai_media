import Image from "next/image";
import { FileImage } from "lucide-react";
import { getPrismaClient } from "@/lib/prisma";
import { MediaUploadForm } from "@/components/media-upload-form";
import { CopyMediaUrlButton, DeleteMediaButton } from "@/components/media-asset-actions";

export const dynamic = "force-dynamic";

export default async function AdminMediaPage() {
  const assets = await getPrismaClient().mediaAsset.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <>
      <div className="admin-topline"><span className="admin-breadcrumb">Workspace / Media Library</span></div>
      <h1 className="admin-title">Media Library</h1>
      <p className="admin-intro">Simpan gambar artikel secara lokal di HomeServer. File dibatasi 5 MB dan diperiksa berdasarkan signature format.</p>

      <MediaUploadForm />

      <div className="admin-media-heading">
        <div><p className="admin-form-eyebrow">PERSISTENT STORAGE</p><h2>Gambar tersimpan <span>{assets.length}</span></h2></div>
      </div>

      {assets.length ? (
        <div className="admin-media-grid">
          {assets.map((asset) => {
            const url = "/media/" + asset.storageKey;
            return (
              <article className="admin-media-card" key={asset.id}>
                <div className="admin-media-preview">
                  <Image src={url} alt={asset.altText ?? asset.originalName} width={420} height={260} unoptimized />
                </div>
                <div className="admin-media-card-body">
                  <strong title={asset.originalName}>{asset.originalName}</strong>
                  <small>{(asset.sizeBytes / 1024).toFixed(0)} KB · {asset.mimeType}</small>
                  {asset.altText ? <p>{asset.altText}</p> : null}
                  {asset.attribution ? <small>Kredit: {asset.attribution}</small> : null}
                  <div className="admin-media-card-actions">
                    <CopyMediaUrlButton url={url} />
                    <DeleteMediaButton id={asset.id} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="admin-media-empty"><FileImage size={26} /><strong>Belum ada gambar</strong><span>Gambar yang diunggah akan muncul di sini dan dapat digunakan di editor artikel.</span></div>
      )}
    </>
  );
}
