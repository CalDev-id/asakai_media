import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword } from "better-auth/crypto";
import { getPrismaClient } from "@/lib/prisma";
import { authorizeApiAdmin } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

const createAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});

export async function GET(request: Request) {
  const auth = await authorizeApiAdmin(request, true);
  if (auth.response) return auth.response;

  const users = await getPrismaClient().user.findMany({
    where: { role: "ADMIN" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      disabledAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ users }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const auth = await authorizeApiAdmin(request, true);
  if (auth.response) return auth.response;

  const input = await request.json().catch(() => null);
  const parsed = createAdminSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: "Nama, email, atau kata sandi tidak valid. Password minimal 8 karakter." }, { status: 400 });
  }

  const data = parsed.data;
  const email = data.email.toLowerCase();
  const prisma = getPrismaClient();

  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return NextResponse.json({ error: "Email sudah digunakan." }, { status: 409 });
  }

  try {
    const passwordHash = await hashPassword(data.password);
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: data.name,
          email,
          emailVerified: true,
          role: "ADMIN",
        },
        select: { id: true, name: true, email: true, role: true, disabledAt: true, createdAt: true },
      });

      await tx.account.create({
        data: {
          id: randomUUID(),
          accountId: created.id,
          providerId: "credential",
          userId: created.id,
          password: passwordHash,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: auth.user.id,
          action: "user.admin_create",
          entityType: "User",
          entityId: created.id,
          metadata: { role: "ADMIN" },
        },
      });

      return created;
    });

    return NextResponse.json({ user }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[ADMIN_USER_CREATE]", error);
    return NextResponse.json({ error: "Akun Admin gagal dibuat." }, { status: 500 });
  }
}
