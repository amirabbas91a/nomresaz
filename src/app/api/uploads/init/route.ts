import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { files, fileUploads } from "@/db/schema";
import { handler, HttpError, needStaff, readJson } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getSetting } from "@/lib/settings";

const ALLOWED_MIME = new Set([
  "video/mp4",
  "video/webm",
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const CHUNK_SIZE = 1024 * 1024; // 1 MB per chunk (Worker-safe)

const schema = z.object({
  name: z.string().trim().min(1).max(200),
  mime: z.string().min(3).max(120),
  totalSize: z.number().int().positive(),
  isPublic: z.boolean().optional(),
});

export const POST = handler(async (req) => {
  const user = await needStaff();
  await ensureUpgradedSchema();
  const b = schema.parse(await readJson(req));
  const mime = b.mime.split(";")[0].toLowerCase();
  if (!ALLOWED_MIME.has(mime)) {
    throw new HttpError(415, "نوع فایل مجاز نیست (MP4, WebM, PDF, PNG, JPEG, WebP).");
  }

  const limits = await getSetting<{ maxFileMb?: number; quotaPerAdminMb?: number }>("upload_limits", {});
  const maxFileBytes = (limits.maxFileMb ?? 60) * 1024 * 1024;
  const quotaBytes = (limits.quotaPerAdminMb ?? 500) * 1024 * 1024;

  if (b.totalSize > maxFileBytes) {
    throw new HttpError(413, `حجم فایل از سقف مجاز (${limits.maxFileMb ?? 60} مگابایت) بیشتر است.`);
  }

  const [{ used }] = await db
    .select({ used: sql<number>`coalesce(sum(${files.size}), 0)::bigint` })
    .from(files)
    .where(eq(files.ownerId, user.id));

  if (Number(used) + b.totalSize > quotaBytes) {
    throw new HttpError(413, `سهمیه فضای ذخیره‌سازی شما (${limits.quotaPerAdminMb ?? 500} مگابایت) تکمیل شده است.`);
  }

  const totalChunks = Math.ceil(b.totalSize / CHUNK_SIZE);
  const [up] = await db
    .insert(fileUploads)
    .values({
      ownerId: user.id,
      name: b.name,
      mime,
      totalSize: b.totalSize,
      chunkSize: CHUNK_SIZE,
      totalChunks,
      uploadedChunks: [],
      isPublic: !!b.isPublic,
      status: "uploading",
    })
    .returning();

  return { uploadId: up.id, chunkSize: CHUNK_SIZE, totalChunks };
});
