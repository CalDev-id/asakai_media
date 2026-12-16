import sharp from "sharp";

const MAX_PIXELS = 16 * 1024 * 1024;
const MAX_SIDE = 1920;
const TARGET_BYTES = 200 * 1024;
const MAX_UPLOADS = 2;
let activeUploads = 0;

// Bound multipart buffering as well as image decoding. Do not queue unbounded
// agent requests in a process with a 768 MiB memory limit.
export function acquireImageUpload(): (() => void) | null {
  if (activeUploads >= MAX_UPLOADS) return null;
  activeUploads++;
  let released = false;
  return () => {
    if (!released) { activeUploads--; released = true; }
  };
}

export class UnsupportedUploadImage extends Error {}
export class InvalidUploadImage extends Error {}

function detectImage(buffer: Buffer): { mimeType: string; extension: string } | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { mimeType: "image/png", extension: "png" };
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return { mimeType: "image/webp", extension: "webp" };
  }
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buffer.subarray(8, 12).toString("ascii");
    if (brand === "avif" || brand === "avis") return { mimeType: "image/avif", extension: "avif" };
  }
  return null;
}

// APNG is not always exposed as multi-page by the PNG decoder. Never flatten it.
function isAnimatedPng(buffer: Buffer): boolean {
  let offset = 8;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    if (offset + 12 + length > buffer.length) return false;
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    if (type === "acTL") return true;
    if (type === "IDAT" || type === "IEND") return false;
    offset += 12 + length;
  }
  return false;
}

export async function optimizeUploadImage(buffer: Buffer) {
  const detected = detectImage(buffer);
  if (!detected) throw new UnsupportedUploadImage("Unsupported image format.");
  const inputOptions = { limitInputPixels: MAX_PIXELS, failOn: "error" as const, sequentialRead: true };
  try {
    const metadata = await sharp(buffer, inputOptions).metadata();
    if (!metadata.width || !metadata.height || metadata.width * metadata.height > MAX_PIXELS) {
      throw new Error("Image exceeds pixel limit.");
    }

    const animated = (metadata.pages ?? 1) > 1 ||
      (detected.extension === "png" && isAnimatedPng(buffer)) ||
      (detected.extension === "avif" && buffer.toString("ascii", 8, 12) === "avis");
    const original = { buffer, ...detected };
    if (animated) return original;

    async function encode(quality: number) {
      return sharp(buffer, inputOptions)
        .autoOrient()
        .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
        .webp({ quality, alphaQuality: 100, effort: 3 })
        .timeout({ seconds: 20 })
        .toBuffer();
    }
    let optimized = await encode(82);
    // Quality, transparency and aspect ratio take precedence over a soft size target.
    if (optimized.length > TARGET_BYTES && buffer.length > TARGET_BYTES) {
      const smaller = await encode(72);
      if (smaller.length < optimized.length) optimized = smaller;
    }

    // Never increase disk usage to enforce a soft resolution target.
    if (optimized.length >= buffer.length) return original;
    return { buffer: optimized, mimeType: "image/webp", extension: "webp" };
  } catch {
    throw new InvalidUploadImage("Image cannot be decoded or exceeds the 16 megapixel limit.");
  }
}
