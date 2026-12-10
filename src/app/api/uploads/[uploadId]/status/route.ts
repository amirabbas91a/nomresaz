import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { fileChunks, fileUploads } from "@/db/schema";
import { handler, HttpError, needStaff } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const GET = handler<{ params: Promise<{ uploadId: string }> }>(async (_req, ctx) => {
  const user = await needStaff();
  await ensureUpgradedSchema();
  const { uploadId } = await ctx.params;
  const [up] = await db
    .select()
    .from(fileUploads)
    .where(and(eq(fileUploads.id, uploadId), eq(fileUploads.ownerId, user.id)));
  if (!up) throw new HttpError(404, "بارگذاری یافت نشد.");
  return {
    uploadId: up.id,
    status: up.status,
    totalChunks: up.totalChunks,
    uploadedChunks: up.uploadedChunks,
    fileId: up.fileId,
  };
});

export const DELETE = handler<{ params: Promise<{ uploadId: string }> }>(async (_req, ctx) => {
  const user = await needStaff();
  await ensureUpgradedSchema();
  const { uploadId } = await ctx.params;
  await db.delete(fileChunks).where(eq(fileChunks.uploadId, uploadId));
  await db
    .update(fileUploads)
    .set({ status: "canceled", updatedAt: new Date() })
    .where(and(eq(fileUploads.id, uploadId), eq(fileUploads.ownerId, user.id)));
  return { ok: true };
});
