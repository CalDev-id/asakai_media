/**
 * Local export only. No uploads or production writes.
 * The manifest is published last, after a consistent read-only snapshot.
 */
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, writeFile, rename, rm, rmdir, mkdtemp } from "node:fs/promises";
import path from "node:path";
import { getPrismaClient } from "../src/lib/prisma";
import { mapDbArticle, toPublicArticleSummary } from "../src/lib/public-content";
import { collectMediaReferences, localMediaKey } from "../src/lib/media-references";
import type { Locale } from "../src/lib/site";
import { snapshotPublicationWindow, SNAPSHOT_RETENTION_DAYS } from "../src/lib/snapshot-window";

const hash = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const slugPattern = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u;
const origin = "https://asakai.id";
const PAGE_SIZE = 50;
const MAX_TRANSLATIONS = 100_000;
const MAX_MANIFEST_BYTES = 64 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const configuredLimit = Number(process.env.ASAKAI_SNAPSHOT_MAX_BYTES || 0);
if (!Number.isSafeInteger(configuredLimit) || configuredLimit < 0) throw new Error("Invalid snapshot size limit");
const mediaDir = process.env.MEDIA_STORAGE_DIR || "/data/media";

type ImageInfo = { size: number; mime: string; sha256: string };
type IndexEntry = ReturnType<typeof toPublicArticleSummary> & {
  object: string; publishedAt: string; updatedAt: string; isNews: boolean; alternates: Partial<Record<Locale, string>>;
};

function normalizeContent(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeContent);
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = Object.create(null);
  for (const [key, child] of Object.entries(value)) {
    const mediaKey = key === "src" ? localMediaKey(child) : null;
    out[key] = mediaKey ? "/media/assets/" + mediaKey : normalizeContent(child);
  }
  return out;
}

async function copyAsset(key: string, size: number, mime: string, staging: string): Promise<ImageInfo> {
  if (size < 1 || size > MAX_IMAGE_BYTES) throw new Error("Invalid published image size.");
  const handle = await open(path.join(mediaDir, key), constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size !== size) throw new Error("Image size mismatch.");
    const bytes = await handle.readFile();
    if (bytes.length !== size) throw new Error("Image changed during export.");
    // The NUC publisher can read the original immutable media directly.
    if (process.env.ASAKAI_SNAPSHOT_REFERENCE_MEDIA !== "1") {
      await writeFile(path.join(staging, "assets", key), bytes, { mode: 0o600, flag: "wx" });
    }
    return { size, mime, sha256: hash(bytes) };
  } finally { await handle.close(); }
}

async function main() {
  const arg = process.argv[2];
  if (!arg || !path.isAbsolute(arg)) throw new Error("Supply a new absolute output directory.");
  const output = path.resolve(arg);
  const prisma = getPrismaClient();
  const publicationWindow = snapshotPublicationWindow();
  const staging = await mkdtemp(path.join(path.dirname(output), ".asakai-snapshot-"));
  try {
    await mkdir(path.join(staging, "articles"));
    await mkdir(path.join(staging, "assets"));
    const index: Record<Locale, IndexEntry[]> = { id: [], en: [] };
    const images: Record<string, ImageInfo> = Object.create(null);
    const lastImagePublication = new Map<string, number>();
    let translations = 0;
    let estimatedManifestBytes = 100;
    let writtenBytes = 0;
    const reserve = (size: number) => {
      writtenBytes += size;
      if (configuredLimit && writtenBytes > configuredLimit) throw new Error("Local snapshot size limit exceeded.");
    };
    const addSize = (value: unknown) => {
      estimatedManifestBytes += Buffer.byteLength(JSON.stringify(value)) + 2;
      if (estimatedManifestBytes > MAX_MANIFEST_BYTES) throw new Error("Snapshot manifest exceeds size limit.");
    };

    // One repeatable-read transaction keeps pages and related data consistent
    // while normal publishers continue writing. Keyset pagination handles ties.
    await prisma.$transaction(async tx => {
      for (const locale of ["id", "en"] as const) {
        let cursor: { publishedAt: Date; id: string } | undefined;
        while (true) {
          const rows = await tx.postTranslation.findMany({
            where: {
              locale, status: "PUBLISHED", isSample: false, publishedAt: publicationWindow,
              post: { deletedAt: null },
              ...(cursor ? { OR: [
                { publishedAt: { lt: cursor.publishedAt } },
                { publishedAt: cursor.publishedAt, id: { gt: cursor.id } },
              ] } : {}),
            },
            select: {
              id: true, locale: true, title: true, slug: true, excerpt: true,
              seoTitle: true, metaDescription: true, contentJson: true, isSample: true,
              sources: true, publishedAt: true, updatedAt: true,
              post: { select: {
                isFeatured: true, isNews: true, author: { select: { name: true } },
                category: { select: { key: true, translations: { select: { locale: true, name: true } } } },
                featuredImage: { select: { storageKey: true, altText: true, deletedAt: true } },
                translations: {
                  where: { status: "PUBLISHED", isSample: false, publishedAt: publicationWindow },
                  select: { locale: true, slug: true }, orderBy: { locale: "asc" },
                },
              } },
            },
            orderBy: [{ publishedAt: "desc" }, { id: "asc" }], take: PAGE_SIZE,
          });
          if (!rows.length) break;
          translations += rows.length;
          if (translations > MAX_TRANSLATIONS) throw new Error("Snapshot translation limit exceeded.");
          const pageKeys = new Set<string>();
          for (const row of rows) {
            if (!row.publishedAt || !slugPattern.test(row.slug)) throw new Error("Invalid published article.");
            if (row.post.featuredImage?.deletedAt) throw new Error("Published article uses deleted image.");
            const article = mapDbArticle({
              ...row, post: { ...row.post, category: { ...row.post.category,
                translations: row.post.category.translations.filter(t => t.locale === locale) } },
            }, locale);
            if (!article) throw new Error("Unknown article category.");
            const trackImage = (key: string) => {
              const published = row.publishedAt!.getTime();
              lastImagePublication.set(key, Math.max(lastImagePublication.get(key) ?? 0, published));
              if (!images[key]) pageKeys.add(key);
            };
            for (const key of collectMediaReferences(article.contentJson, article.sources)) trackImage(key);
            article.contentJson = normalizeContent(article.contentJson);
            if (article.featuredImageUrl) {
              const key = localMediaKey(article.featuredImageUrl);
              if (!key) throw new Error("Invalid featured image.");
              trackImage(key);
              article.featuredImageUrl = "/media/assets/" + key;
            }
            const alternates: Partial<Record<Locale, string>> = {};
            for (const translation of row.post.translations) {
              if (!slugPattern.test(translation.slug)) throw new Error("Invalid alternate slug.");
              alternates[translation.locale] = origin + "/media/" + translation.locale +
                "/article/" + encodeURIComponent(translation.slug) + "/";
            }
            const body = JSON.stringify({ article, alternates });
            const object = "articles/" + hash(body) + ".json";
            reserve(Buffer.byteLength(body));
            await writeFile(path.join(staging, object), body, { mode: 0o600, flag: "w" });
            const entry = { ...toPublicArticleSummary(article), object, publishedAt: row.publishedAt.toISOString(),
              updatedAt: row.updatedAt.toISOString(), isNews: row.post.isNews, alternates };
            addSize(entry);
            index[locale].push(entry);
          }
          const keys = [...pageKeys];
          for (let offset = 0; offset < keys.length; offset += 200) {
            const batch = keys.slice(offset, offset + 200);
            const assets = await tx.mediaAsset.findMany({
              where: { deletedAt: null, storageKey: { in: batch } },
              select: { storageKey: true, sizeBytes: true, mimeType: true },
            });
            if (assets.length !== batch.length) throw new Error("Published image missing from active media library.");
            for (const asset of assets) {
              reserve(asset.sizeBytes);
              const info = await copyAsset(asset.storageKey, asset.sizeBytes, asset.mimeType, staging);
              addSize({ [asset.storageKey]: info });
              images[asset.storageKey] = info;
            }
          }
          const last = rows[rows.length - 1];
          if (!last.publishedAt) throw new Error("Missing pagination date.");
          cursor = { publishedAt: last.publishedAt, id: last.id };
          if (rows.length < PAGE_SIZE) break;
        }
      }
    }, { isolationLevel: "RepeatableRead", timeout: 300_000, maxWait: 5_000 });

    const sortedImages = Object.fromEntries(Object.entries(images).sort(([a], [b]) => a.localeCompare(b, "en"))
      .map(([key, info]) => {
        const published = lastImagePublication.get(key);
        if (published === undefined) throw new Error("Missing image publication time.");
        const expiresAt = new Date(published + SNAPSHOT_RETENTION_DAYS * 86_400_000).toISOString();
        return [key, { ...info, expiresAt }];
      }));
    const manifest = JSON.stringify({ version: 1, index, images: sortedImages });
    const manifestBytes = Buffer.byteLength(manifest);
    if (manifestBytes > MAX_MANIFEST_BYTES) throw new Error("Snapshot manifest exceeds size limit.");
    reserve(manifestBytes);
    await writeFile(path.join(staging, "manifest.json"), manifest, { mode: 0o600, flag: "wx" });
    // Reserve a new output directory. Never overwrite a prior snapshot.
    await mkdir(output, { mode: 0o700 });
    try { await rename(staging, output); } catch (error) { await rmdir(output).catch(() => undefined); throw error; }
    console.log(JSON.stringify({ translations, referencedImages: Object.keys(images).length, manifestBytes, sha256: hash(manifest) }));
  } finally {
    await rm(staging, { recursive: true, force: true });
    await prisma.$disconnect();
  }
}
main().catch(error => {
  console.error("Snapshot export failed:", error instanceof Error ? error.message : "unknown");
  process.exitCode = 1;
});
