import { randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { authorizeApiAdmin } from "@/lib/api-auth";
import { readBoundedBody, RequestTooLarge } from "@/lib/bounded-body";
import { acquireImageUpload, optimizeUploadImage, UnsupportedUploadImage, InvalidUploadImage } from "@/lib/optimize-upload-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_REQUEST_SIZE = MAX_FILE_SIZE + 64 * 1024;

export async function POST(request: Request) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;
  const release = acquireImageUpload();
  if (!release) {
    return NextResponse.json({ error: "Upload sedang sibuk. Coba lagi sebentar." }, {
      status: 503, headers: { "Retry-After": "3" },
    });
  }
  try {
    return await uploadImage(request, auth.user.id);
  } finally {
    release();
  }
}

async function uploadImage(request: Request, userId: string) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data(?:;|$)/i.test(contentType)) {
    return NextResponse.json({ error: "Form upload tidak valid." }, { status: 415 });
  }

  let file: File;
  let altText = "";
  let caption = "";
  let attribution = "";

  try {
    const body = await readBoundedBody(request, MAX_REQUEST_SIZE);
    const form = await new Response(body, { headers: { "Content-Type": contentType } }).formData();
    const value = form.get("file");
    if (!(value instanceof File) || form.getAll("file").length !== 1) {
      return NextResponse.json({ error: "Pilih satu file gambar." }, { status: 400 });
    }
    file = value;
    altText = String(form.get("altText") ?? "").trim();
    caption = String(form.get("caption") ?? "").trim();
    attribution = String(form.get("attribution") ?? "").trim();
  } catch (error) {
    if (error instanceof RequestTooLarge) {
      return NextResponse.json({ error: "Ukuran permintaan upload melebihi batas 5 MB." }, { status: 413 });
    }
    return NextResponse.json({ error: "Form upload tidak valid." }, { status: 400 });
  }

  if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Ukuran file harus lebih dari 0 dan maksimal 5 MB." }, { status: 400 });
  }
  if (altText.length > 220 || caption.length > 300 || attribution.length > 300) {
    return NextResponse.json({ error: "Teks alternatif, caption, atau atribusi terlalu panjang." }, { status: 400 });
  }

  let optimized: Awaited<ReturnType<typeof optimizeUploadImage>>;
  try {
    optimized = await optimizeUploadImage(Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    if (error instanceof UnsupportedUploadImage) {
      return NextResponse.json({ error: "Format tidak didukung. Gunakan JPEG, PNG, WebP, atau AVIF." }, { status: 415 });
    }
    if (error instanceof InvalidUploadImage) {
      return NextResponse.json({ error: "Gambar rusak atau melebihi batas 16 megapiksel." }, { status: 422 });
    }
    return NextResponse.json({ error: "Gambar gagal diproses." }, { status: 500 });
  }
  const { buffer, mimeType, extension } = optimized;
  const storageKey = randomUUID() + "." + extension;
  const storageDir = process.env.MEDIA_STORAGE_DIR ?? "/data/media";
  const filePath = path.join(/*turbopackIgnore: true*/ storageDir, storageKey);
  const originalName = path.basename(file.name).replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(0, 255) || "image";

  try {
    await mkdir(storageDir, { recursive: true, mode: 0o750 });
    await writeFile(filePath, buffer, { flag: "wx", mode: 0o640 });

    const asset = await getPrismaClient().mediaAsset.create({
      data: {
        storageKey,
        originalName,
        storedName: storageKey,
        mimeType,
        sizeBytes: buffer.length,
        altText: altText || null,
        caption: caption || null,
        attribution: attribution || null,
        createdById: userId,
      },
      select: {
        id: true,
        storageKey: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
      },
    });

    return NextResponse.json({ asset, url: "/media/" + storageKey }, { status: 201 });
  } catch {
    await unlink(filePath).catch(() => undefined);
    return NextResponse.json({ error: "Gambar gagal disimpan. Periksa ruang penyimpanan dan koneksi database." }, { status: 500 });
  }
}
