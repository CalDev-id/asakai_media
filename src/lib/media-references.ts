// Keep the advisory lock pair in sync with scripts/media-retention.py.
// Shared for article writes; exclusive for the retention transaction.
export const MEDIA_LOCK_NAMESPACE = 6172026;
export const MEDIA_LOCK_KEY = 7301;

const storageKeyPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(?:jpg|png|webp|avif)$/i;
const mediaHosts = new Set(["asakai.id", "media-api.asakai.id", "media.asakai.id"]);
const base = "https://asakai.id";

export function localMediaKey(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value, base);
    if (!["https:", "http:"].includes(url.protocol) || !mediaHosts.has(url.hostname)) return null;
    const match = /^\/media\/(?:assets\/)?([^/]+)$/.exec(url.pathname);
    if (!match || !storageKeyPattern.test(match[1])) return null;
    return match[1];
  } catch {
    return null;
  }
}

export function collectMediaReferences(document: unknown, sources: {url: string}[] = []): string[] {
  const keys = new Set<string>();
  function add(value: unknown) {
    const key = localMediaKey(value);
    if (key) keys.add(key);
  }
  function visit(value: unknown) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return;
    const node = value as Record<string, unknown>;
    if (node.type === "image") {
      const attrs = node.attrs as Record<string, unknown> | undefined;
      const key = localMediaKey(attrs?.src);
      if (!key) throw new Error("Gambar di dalam artikel tidak valid. Unggah ulang gambar tersebut.");
      keys.add(key);
    }
    if (Array.isArray(node.marks)) for (const mark of node.marks) {
      if (mark && typeof mark === "object" && mark.type === "link") add(mark.attrs?.href);
    }
    if (Array.isArray(node.content)) node.content.forEach(visit);
  }
  visit(document);
  sources.forEach(source => add(source.url));
  return [...keys];
}
