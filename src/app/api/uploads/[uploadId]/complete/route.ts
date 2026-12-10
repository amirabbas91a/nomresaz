import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { fileChunks, files, fileUploads } from "@/db/schema";
import { handler, HttpError, needStaff } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { ensureUpgradedSchema } from "@/lib/migrate";

function magicOk(mime: string, b: Buffer) {
  if (mime === "application/pdf") return b.subarray(0, 4).toString() === "%PDF";
  if (mime === "image/png") return b[0] === 0x89 && b.subarray(1, 4).toString() === "PNG";
  if (mime === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8;
  if (mime === "image/webp") return b.subarray(8, 12).toString() === "WEBP";
  if (mime === "video/mp4") return b.subarray(4, 8).toString() === "ftyp";
  if (mime === "video/webm") return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  return true;
}

export const POST = handler<{ params: Promise<{ uploadId: string }> }>(async (_req, ctx) => {
  const user = await needStaff();
  await ensureUpgradedSchema();
  const { uploadId } = await ctx.params;

  const [up] = await db
    .select()
    .from(fileUploads)
    .where(and(eq(fileUploads.id, uploadId), eq(fileUploads.ownerId, user.id)));
  if (!up) throw new HttpError(404, "بارگذاری یافت نشد.");
  if (up.status === "completed" && up.fileId) {
    return { fileId: up.fileId, url: `/api/files/${up.fileId}` };
  }
  if (up.uploadedChunks.length < up.totalChunks) {
    throw new HttpError(400, "هنوز همه بخش‌های فایل دریافت نشده‌اند.");
  }

  const [firstChunk] = await db
    .select()
    .from(fileChunks)
    .where(and(eq(fileChunks.uploadId, uploadId), eq(fileChunks.chunkIndex, 0)));
  if (!firstChunk || !magicOk(up.mime, firstChunk.data)) {
    throw new HttpError(415, "امضای فایل با نوع اعلام‌شده مطابقت ندارد.");
  }

  // Keep chunks in file_chunks and reference via storage marker chunks:<uploadId>
  // so large videos & PDFs stream via HTTP Range 206 without buffering whole file in Worker RAM.
  const [f] = await db
    .insert(files)
    .values({
      name: up.name.slice(0, 200),
      mime: up.mime,
      size: up.totalSize,
      data: null,
      telegramFileId: `chunks:${uploadId}`,
      ownerId: user.id,
      isPublic: up.isPublic,
    })
    .returning({ id: files.id, name: files.name, size: files.size, mime: files.mime });

  await db
    .update(fileUploads)
    .set({ status: "completed", fileId: f.id, updatedAt: new Date() })
    .where(eq(fileUploads.id, uploadId));

  await logAudit({ user, action: "file.chunked.complete", entity: "files", entityId: f.id });
  return { file: f, fileId: f.id, url: `/api/files/${f.id}` };
});
