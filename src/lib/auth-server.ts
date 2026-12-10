import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getPrismaClient } from "@/lib/prisma";

export const getSuperAdmin = cache(async function getSuperAdmin() {
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });

  if (!session) return null;

  const user = await getPrismaClient().user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      disabledAt: true,
    },
  });

  if (!user || user.role !== "SUPER_ADMIN" || user.disabledAt) {
    return null;
  }

  return { user, session: session.session };
});

export async function requireSuperAdmin() {
  const admin = await getSuperAdmin();

  if (!admin) {
    redirect("/admin/login");
  }

  return admin;
}
