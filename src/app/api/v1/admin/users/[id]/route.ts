import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword } from "better-auth/crypto";
import { getPrismaClient } from "@/lib/prisma";
import { authorizeApiAdmin } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

const updateAdminSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  disabled: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
}).refine((value) => value.name !== undefined || value.disabled !== undefined || value.password !== undefined);

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiAdmin(request, true);
  if (auth.response) return auth.response;

  const { id } = await params;
  if (!id || id.length > 40) return NextResponse.json({ error: "ID pengguna tidak valid." }, { status: 400 });
  if (id === auth.user.id) return NextResponse.json({ error: "Super Admin tidak dapat menonaktifkan atau mengubah akun sendiri melalui halaman ini." }, { status: 400 });

  const input = await request.json().catch(() => null);
  const parsed = updateAdminSchema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Data perubahan tidak valid." }, { status: 400 });

  const prisma = getPrismaClient();
  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true },
  });
  if (!target || target.role !== "ADMIN") {
    return NextResponse.json({ error: "Akun Admin tidak ditemukan." }, { status: 404 });
  }

  const data = parsed.data;
  try {
    const passwordHash = data.password ? await hashPassword(data.password) : null;
    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.disabled !== undefined ? { disabledAt: data.disabled ? new Date() : null } : {}),
        },
        select: { id: true, name: true, email: true, role: true, disabledAt: true, createdAt: true },
      });

      if (passwordHash) {
        await tx.account.upsert({
          where: { providerId_accountId: { providerId: "credential", accountId: id } },
          create: {
            id: randomUUID(),
            accountId: id,
            providerId: "credential",
            userId: id,
            password: passwordHash,
          },
          update: { password: passwordHash },
        });
      }

      if (data.disabled === true || passwordHash) {
        await tx.session.deleteMany({ where: { userId: id } });
      }

      await tx.auditLog.create({
        data: {
          actorId: auth.user.id,
          action: data.disabled === true ? "user.admin_disable" : data.disabled === false ? "user.admin_enable" : passwordHash ? "user.admin_password_reset" : "user.admin_update",
          entityType: "User",
          entityId: id,
          metadata: { nameChanged: data.name !== undefined, disabled: data.disabled ?? null, passwordReset: Boolean(passwordHash) },
        },
      });

      return user;
    });

    return NextResponse.json({ user: updated }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[ADMIN_USER_UPDATE]", error);
    return NextResponse.json({ error: "Akun Admin gagal diperbarui." }, { status: 500 });
  }
}
