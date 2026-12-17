import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma";
import { normalizeSlug } from "@/lib/article-validation";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
const url = z.string().url().max(2048).refine(value => {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.port && u.hostname.includes(".") && !/^(localhost|.*\.localhost|.*\.local|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u.hostname) && !u.hostname.includes(":");
  } catch { return false; }
});
const inputSchema = z.object({
  sourceUrl: url, imageUrl: url,
  sourceName: z.string().trim().min(1).max(160),
  discordMessageId: z.string().regex(/^\d{10,25}$/),
  title: z.string().trim().min(1).max(220),
  excerpt: z.string().trim().min(1).max(360),
  content: z.string().trim().min(40).max(12000),
  category: z.enum(["anime", "manga", "gaming", "vtuber", "culture"]),
}).strict();
function authorized(request: Request) {
  const expected = process.env.WEBSEKAI_INGEST_TOKEN;
  const provided = request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
  if (!expected || expected.length < 32 || provided.length !== expected.length) return false;
  const a = Buffer.from(provided); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const raw = await request.text();
  if (raw.length > 24_000) return NextResponse.json({ error: "Payload too large" }, { status: 413, headers });
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers }); }
  const parsed = inputSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid article" }, { status: 400, headers });
  const data = parsed.data;
  const key = createHash("sha256").update(data.sourceUrl).digest("hex");
  const slug = (normalizeSlug(data.title).slice(0, 195) || "berita") + "-" + key.slice(0, 12);
  const prisma = getPrismaClient();
  try {
    const existing = await prisma.post.findUnique({ where: { sourceEventKey: key }, select: { id: true } });
    if (existing) return NextResponse.json({ ok: true, duplicate: true, postId: existing.id }, { headers });
    const [actor, category] = await Promise.all([
      prisma.user.findFirst({ where: { role: "SUPER_ADMIN", disabledAt: null }, orderBy: { createdAt: "asc" }, select: { id: true } }),
      prisma.category.findUnique({ where: { key: data.category }, select: { id: true } }),
    ]);
    if (!actor || !category) return NextResponse.json({ error: "Publishing configuration unavailable" }, { status: 503, headers });
    const result = await prisma.$transaction(async tx => {
      const post = await tx.post.create({ data: {
        authorId: actor.id, categoryId: category.id, externalImageUrl: data.imageUrl, sourceEventKey: key, isNews: true,
        translations: { create: { locale: "id", title: data.title, slug, excerpt: data.excerpt,
          contentJson: { type: "doc", content: data.content.split(/\n\s*\n/).map(text => ({ type: "paragraph", content: [{ type: "text", text }] })) },
          sources: [{ label: data.sourceName, url: data.sourceUrl }], status: "PUBLISHED", publishedAt: new Date() } },
      }, select: { id: true } });
      await tx.auditLog.create({ data: { actorId: actor.id, action: "post.create", entityType: "Post", entityId: post.id, metadata: { source: "websekai", discordMessageId: data.discordMessageId } } });
      return post;
    });
    return NextResponse.json({ ok: true, duplicate: false, postId: result.id }, { status: 201, headers });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await prisma.post.findUnique({ where: { sourceEventKey: key }, select: { id: true } });
      if (existing) return NextResponse.json({ ok: true, duplicate: true, postId: existing.id }, { headers });
    }
    console.error("[WEBSEKAI_INGEST]", error);
    return NextResponse.json({ error: "Publishing failed" }, { status: 503, headers });
  }
}
