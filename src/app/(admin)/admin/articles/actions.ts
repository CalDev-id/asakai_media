"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth-server";
import { deleteArticleRecord, saveArticleRecord, type ArticleSaveInput } from "@/lib/article-service";

function refreshArticlePaths(categoryKey: string) {
  for (const path of [
    "/admin",
    "/admin/articles",
    "/id",
    "/en",
    "/id/news",
    "/en/news",
    "/id/" + categoryKey,
    "/en/" + categoryKey,
  ]) {
    revalidatePath(path);
  }
}

export type { ArticleSaveInput };

export async function saveArticle(input: ArticleSaveInput) {
  const admin = await requireAdmin();
  const result = await saveArticleRecord(admin.user.id, input);
  if (result.ok) refreshArticlePaths(result.categoryKey);
  return result;
}

export async function deleteArticle(id: string) {
  const admin = await requireAdmin();
  const result = await deleteArticleRecord(admin.user.id, id);
  if (result.ok) refreshArticlePaths(result.categoryKey);
  return result;
}
