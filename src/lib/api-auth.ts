import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getPrismaClient } from "@/lib/prisma";

export async function authorizeApiAdmin(request: Request, superAdminOnly = false) {
  const safeMethod = ["GET", "HEAD", "OPTIONS"].includes(request.method);
  if (!safeMethod && request.headers.get("sec-fetch-site") === "cross-site") {
    return {
      user: null,
      response: NextResponse.json({ error: "Permintaan lintas situs ditolak." }, { status: 403, headers: { "Cache-Control": "private, no-store" } }),
    };
  }
  const requestOrigin = request.headers.get("origin");
  if (requestOrigin) {
    let normalizedOrigin: string;
    try {
      normalizedOrigin = new URL(requestOrigin).origin;
    } catch {
      return {
        user: null,
        response: NextResponse.json({ error: "Origin tidak valid." }, { status: 403 }),
      };
    }

    const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
    const configuredOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean);
    const allowedOrigins = new Set([
      new URL(baseURL).origin,
      "https://asakai.id",
      ...configuredOrigins.map((origin) => {
        try { return new URL(origin).origin; } catch { return ""; }
      }),
    ]);

    if (!allowedOrigins.has(normalizedOrigin)) {
      return {
        user: null,
        response: NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 }),
      };
    }
  }
  const session = await getAuth().api.getSession({ headers: request.headers }).catch(() => null);

  if (!session) {
    return {
      user: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const user = await getPrismaClient().user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      disabledAt: true,
      createdAt: true,
    },
  });

  if (!user || user.disabledAt) {
    return {
      user: null,
      response: NextResponse.json({ error: "Akun tidak aktif." }, { status: 403 }),
    };
  }

  if (user.role !== "SUPER_ADMIN" && user.role !== "ADMIN") {
    return {
      user: null,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  if (superAdminOnly && user.role !== "SUPER_ADMIN") {
    return {
      user: null,
      response: NextResponse.json({ error: "Akses khusus Super Admin." }, { status: 403 }),
    };
  }

  return { user, response: null };
}
