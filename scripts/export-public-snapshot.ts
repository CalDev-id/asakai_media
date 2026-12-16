/**
 * Local export only. No uploads, no production writes, no credentials in output.
 * The manifest is written last; immutable article objects use content hashes.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename, rm, rmdir, mkdtemp } from "node:fs/promises";
import path from "node:path";
import { getPrismaClient } from "../src/lib/prisma";
import { mapDbArticle, toPublicArticleSummary } from "../src/lib/public-content";
import type { Locale } from "../src/lib/site";
import { snapshotPublicationWindow } from "../src/lib/snapshot-window";

const keyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|avif)$/i;
const hash = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const origin = "https://asakai.id";
const MAX_TRANSLATIONS = 5000;
const mediaDir = process.env.MEDIA_STORAGE_DIR || "/data/media";

function assetKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value, origin);
    if (![origin, "https://media-api.asakai.id"].includes(url.origin)) return null;
    const key = url.pathname.replace(/^\/media\/(?:assets\/)?/, "");
    return keyPattern.test(key) ? key : null;
  } catch { return null; }
}

function normalizeContent(value: unknown, keys: Set<string>): unknown {
  if (Array.isArray(value)) return value.map(v => normalizeContent(v, keys));
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = Object.create(null);
  for (const [k,v] of Object.entries(value)) {
    const key = k === "src" ? assetKey(v) : null;
    if (key) { keys.add(key); out[k] = "/media/assets/" + key; }
    else out[k] = normalizeContent(v, keys);
  }
  return out;
}

async function main() {
  const arg = process.argv[2];
  if (!arg || !path.isAbsolute(arg)) throw new Error("Supply a new absolute output directory.");
  const output = path.resolve(arg);
  const prisma = getPrismaClient();
  const publicationWindow = snapshotPublicationWindow();
  const staging = await mkdtemp(path.join(path.dirname(output), ".asakai-snapshot-"));
  try {
    const { rows, assets } = await prisma.$transaction(async tx => {
      const rows = await tx.postTranslation.findMany({
        where: { status: "PUBLISHED", isSample: false, publishedAt: publicationWindow, post: { deletedAt: null } },
        select: {
          locale: true, postId: true, title: true, slug: true, excerpt: true,
          seoTitle: true, metaDescription: true, contentJson: true, isSample: true,
          sources: true, publishedAt: true, updatedAt: true,
          post: { select: { isFeatured: true, isNews: true, author: { select: { name: true } },
            category: { select: { key: true, translations: { select: { locale: true, name: true } } } },
            featuredImage: { select: { storageKey: true, altText: true, deletedAt: true } } } },
        },
        orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
        take: MAX_TRANSLATIONS + 1,
      });
      if (rows.length > MAX_TRANSLATIONS) throw new Error("Snapshot limit exceeded; add pagination before exporting.");
      // Avoid scanning the entire historical media library as the backend grows.
      const referenced = new Set<string>();
      for (const row of rows) {
        normalizeContent(row.contentJson, referenced);
        if (row.post.featuredImage) referenced.add(row.post.featuredImage.storageKey);
      }
      const keys = [...referenced];
      const assets: { storageKey: string; sizeBytes: number; mimeType: string }[] = [];
      for (let offset = 0; offset < keys.length; offset += 200) {
        const batch = await tx.mediaAsset.findMany({
          where: { deletedAt: null, storageKey: { in: keys.slice(offset, offset + 200) } },
          select: { storageKey: true, sizeBytes: true, mimeType: true },
        });
        assets.push(...batch);
      }
      return { rows, assets };
    }, { isolationLevel: "RepeatableRead", timeout: 30000 });
    const available = new Map(assets.map(a => [a.storageKey, a]));
    const keys = new Set<string>();
    const translations = new Map<string, Partial<Record<Locale, string>>>();
    for (const row of rows) {
      if (!slugPattern.test(row.slug)) throw new Error("Invalid published slug.");
      const langs = translations.get(row.postId) || {};
      langs[row.locale] = origin + "/media/" + row.locale + "/article/" + row.slug + "/";
      translations.set(row.postId, langs);
    }
    const index = { id: [] as unknown[], en: [] as unknown[] };
    await mkdir(path.join(staging, "articles"));
    await mkdir(path.join(staging, "assets"));
    for (const row of rows) {
      if (row.post.featuredImage?.deletedAt) throw new Error("Published article uses deleted image.");
      const article = mapDbArticle({
        ...row, post: { ...row.post, category: { ...row.post.category, translations: row.post.category.translations.filter(t => t.locale === row.locale) } },
      }, row.locale);
      if (!article) throw new Error("Unknown article category.");
      article.contentJson = normalizeContent(article.contentJson, keys);
      if (article.featuredImageUrl) {
        const key = assetKey(article.featuredImageUrl);
        if (!key) throw new Error("Invalid featured image.");
        keys.add(key); article.featuredImageUrl = "/media/assets/" + key;
      }
      const body = JSON.stringify({ article, alternates: translations.get(row.postId) || {} });
      const object = "articles/" + hash(body) + ".json";
      await writeFile(path.join(staging, object), body, { mode: 0o600, flag: "w" });
      index[row.locale].push({ ...toPublicArticleSummary(article), object, publishedAt: article.publishedAt,
        updatedAt: article.updatedAt, isNews: article.isNews });
    }
    const images: Record<string,{ size: number; mime: string; sha256: string }> = {};
    for (const key of [...keys].sort()) {
      const asset = available.get(key);
      if (!asset) throw new Error("Published image missing from active media library.");
      const bytes = await readFile(path.join(mediaDir,key));
      if (bytes.length !== asset.sizeBytes || bytes.length > 5 * 1024 * 1024) throw new Error("Image size mismatch.");
      await writeFile(path.join(staging,"assets",key), bytes, {mode:0o600,flag:"wx"});
      images[key] = {size:bytes.length,mime:asset.mimeType,sha256:hash(bytes)};
    }
    const manifest = JSON.stringify({ version: 1, index, images });
    await writeFile(path.join(staging,"manifest.json"),manifest,{mode:0o600,flag:"wx"});
    // Reserve the output path first. Never replace an existing snapshot.
    await mkdir(output,{mode:0o700});
    try { await rename(staging,output); } catch (error) { await rmdir(output).catch(()=>undefined); throw error; }
    console.log(JSON.stringify({ translations: rows.length, referencedImages: keys.size, manifestBytes: Buffer.byteLength(manifest), sha256: hash(manifest) }));
  } finally { await rm(staging,{recursive:true,force:true}); await prisma.$disconnect(); }
}
main().catch(error=>{console.error("Snapshot export failed:",error instanceof Error?error.message:"unknown");process.exitCode=1;});
