import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STORAGE_KEY_PATTERN = /^[a-f0-9-]{36}\.(?:jpg|png|webp|avif)$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ storageKey: string }> },
) {
  const { storageKey } = await params;
  if (!STORAGE_KEY_PATTERN.test(storageKey)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const asset = await getPrismaClient().mediaAsset.findFirst({
    where: { storageKey, deletedAt: null },
    select: { mimeType: true },
  });
  if (!asset) return new NextResponse("Not found", { status: 404 });

  const storageDir = process.env.MEDIA_STORAGE_DIR ?? "/data/media";
  const filePath = path.join(/*turbopackIgnore: true*/ storageDir, storageKey);

  try {
    const buffer = await readFile(/*turbopackIgnore: true*/ filePath);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(buffer.length),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-site",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
