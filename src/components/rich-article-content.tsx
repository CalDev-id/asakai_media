import Image from "next/image";
import type { ReactNode } from "react";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
  return /^\/media\/[a-f0-9-]{20,50}\.(?:jpe?g|png|webp|avif)$/i.test(value) ? value : null;
}

function renderMarks(content: ReactNode, marks: unknown): ReactNode {
  if (!Array.isArray(marks)) return content;

  return marks.reduce<ReactNode>((result, mark) => {
    if (!isRecord(mark)) return result;

    switch (mark.type) {
      case "bold":
        return <strong>{result}</strong>;
      case "italic":
        return <em>{result}</em>;
      case "strike":
        return <s>{result}</s>;
      case "underline":
        return <u>{result}</u>;
      case "code":
        return <code>{result}</code>;
      case "link": {
        const href = isRecord(mark.attrs) ? safeHref(mark.attrs.href) : null;
        return href ? (
          <a href={href} target="_blank" rel="nofollow noopener noreferrer">{result}</a>
        ) : result;
      }
      default:
        return result;
    }
  }, content);
}

function renderNode(node: unknown, key: string): ReactNode {
  if (!isRecord(node) || typeof node.type !== "string") return null;

  const children = Array.isArray(node.content)
    ? node.content.map((child, index) => renderNode(child, key + "-" + index))
    : [];

  switch (node.type) {
    case "doc":
      return <div key={key} className="rich-article-content">{children}</div>;
    case "paragraph":
      return <p key={key}>{children}</p>;
    case "heading": {
      const level = isRecord(node.attrs) && typeof node.attrs.level === "number"
        ? node.attrs.level
        : 2;
      if (level === 3) return <h3 key={key}>{children}</h3>;
      return <h2 key={key}>{children}</h2>;
    }
    case "bulletList":
      return <ul key={key}>{children}</ul>;
    case "orderedList":
      return <ol key={key}>{children}</ol>;
    case "listItem":
      return <li key={key}>{children}</li>;
    case "blockquote":
      return <blockquote key={key}>{children}</blockquote>;
    case "codeBlock":
      return <pre key={key}><code>{children}</code></pre>;
    case "horizontalRule":
      return <hr key={key} />;
    case "hardBreak":
      return <br key={key} />;
    case "image": {
      const attrs = isRecord(node.attrs) ? node.attrs : {};
      const src = safeMediaSrc(attrs.src);
      if (!src) return null;
      const alt = typeof attrs.alt === "string" ? attrs.alt.slice(0, 220) : "";
      const title = typeof attrs.title === "string" ? attrs.title.slice(0, 220) : undefined;
      return (
        <figure key={key} className="rich-article-image">
          <Image src={src} alt={alt} title={title} width={1200} height={800} unoptimized />
          {title ? <figcaption>{title}</figcaption> : null}
        </figure>
      );
    }
    case "text":
      return (
        <span key={key}>
          {renderMarks(typeof node.text === "string" ? node.text.slice(0, 10000) : "", node.marks)}
        </span>
      );
    default:
      return null;
  }
}

export function RichArticleContent({ document }: { document: unknown }) {
  if (!isRecord(document) || document.type !== "doc" || !Array.isArray(document.content)) {
    return null;
  }

  return <>{renderNode(document, "article-root")}</>;
}
