type JsonRecord = Record<string, unknown>;

const containerNodes = new Set([
  "doc", "paragraph", "heading", "bulletList", "orderedList",
  "listItem", "blockquote", "codeBlock",
]);
const leafNodes = new Set(["horizontalRule", "hardBreak"]);
const allowedMarks = new Set(["bold", "italic", "strike", "underline", "code", "link"]);

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeSlug(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 220);
}

function safeHref(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return value;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

function safeMediaSrc(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^\/media\/(?:assets\/)?[a-f0-9-]{20,50}\.(?:jpe?g|png|webp|avif)$/i.test(value) ? value : null;
}

export type SanitizedDocument = {
  type: "doc";
  content: Record<string, unknown>[];
};

export function sanitizeTiptapDocument(value: unknown): SanitizedDocument {
  if (typeof JSON.stringify(value) !== "string" || JSON.stringify(value).length > 300_000) {
    throw new Error("Isi artikel terlalu besar. Batas konten adalah 300 KB per bahasa.");
  }

  let nodeCount = 0;

  function cleanNode(input: unknown, depth: number): Record<string, unknown> | null {
    if (!isRecord(input) || typeof input.type !== "string") return null;
    if (depth > 20) throw new Error("Struktur artikel terlalu dalam.");
    nodeCount += 1;
    if (nodeCount > 3000) throw new Error("Artikel memiliki terlalu banyak elemen.");

    const type = input.type;

    if (type === "text") {
      const text = typeof input.text === "string" ? input.text.slice(0, 10_000) : "";
      if (!text) return null;
      const marks = Array.isArray(input.marks)
        ? input.marks.flatMap((mark) => {
            if (!isRecord(mark) || typeof mark.type !== "string" || !allowedMarks.has(mark.type)) return [];
            if (mark.type === "link") {
              const attrs = isRecord(mark.attrs) ? mark.attrs : {};
              const href = safeHref(attrs.href);
              return href ? [{ type: "link", attrs: { href } }] : [];
            }
            return [{ type: mark.type }];
          })
        : [];
      return marks.length ? { type: "text", text, marks } : { type: "text", text };
    }

    if (type === "image") {
      const attrs = isRecord(input.attrs) ? input.attrs : {};
      const src = safeMediaSrc(attrs.src);
      if (!src) return null;
      return {
        type: "image",
        attrs: {
          src,
          alt: typeof attrs.alt === "string" ? attrs.alt.slice(0, 220) : "",
          title: typeof attrs.title === "string" ? attrs.title.slice(0, 220) : "",
        },
      };
    }

    if (type === "heading") {
      const attrs = isRecord(input.attrs) ? input.attrs : {};
      const level = attrs.level === 3 ? 3 : 2;
      const content = Array.isArray(input.content)
        ? input.content.map((child) => cleanNode(child, depth + 1)).filter(Boolean)
        : [];
      return { type: "heading", attrs: { level }, content };
    }

    if (leafNodes.has(type)) return { type };
    if (!containerNodes.has(type)) return null;

    const content = Array.isArray(input.content)
      ? input.content.map((child) => cleanNode(child, depth + 1)).filter(Boolean)
      : [];

    if (type === "doc" && content.length === 0) {
      return { type: "doc", content: [{ type: "paragraph" }] };
    }
    return { type, content };
  }

  const document = cleanNode(value, 0);
  if (!document || document.type !== "doc" || !Array.isArray(document.content)) {
    throw new Error("Format dokumen artikel tidak valid.");
  }
  return document as SanitizedDocument;
}

export function extractDocumentText(document: unknown): string {
  const parts: string[] = [];

  function visit(value: unknown) {
    if (!isRecord(value)) return;
    if (value.type === "text" && typeof value.text === "string") {
      parts.push(value.text);
    }
    if (Array.isArray(value.content)) value.content.forEach(visit);
  }

  visit(document);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
