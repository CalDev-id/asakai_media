import { open } from "node:fs/promises";
import { Readable } from "node:stream";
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

  let fileHandle: Awaited<ReturnType<typeof open>> | undefined;

  try {
    fileHandle = await open(/*turbopackIgnore: true*/ filePath, "r");
    const fileInfo = await fileHandle.stat();

    if (!fileInfo.isFile()) {
      await fileHandle.close();
      fileHandle = undefined;
      return new NextResponse("Not found", { status: 404 });
    }

    const fileStream = fileHandle.createReadStream();
    fileHandle = undefined;

    return new Response(
      Readable.toWeb(fileStream) as ReadableStream<Uint8Array>,
      {
        status: 200,
        headers: {
          "Content-Type": asset.mimeType,
          "Content-Length": String(fileInfo.size),
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
          "Cross-Origin-Resource-Policy": "same-site",
        },
      },
    );
  } catch {
    await fileHandle?.close().catch(() => undefined);
    return new NextResponse("Not found", { status: 404 });
  }
}
