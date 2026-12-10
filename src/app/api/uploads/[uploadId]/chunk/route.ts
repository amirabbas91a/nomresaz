import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { fileChunks, fileUploads } from "@/db/schema";
import { handler, HttpError, needStaff } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const PUT = handler<{ params: Promise<{ uploadId: string }> }>(async (req, ctx) => {
  const user = await needStaff();
  await ensureUpgradedSchema();
  const { uploadId } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(uploadId)) throw new HttpError(400, "شناسه بارگذاری نامعتبر است.");

  const idx = Number(new URL(req.url).searchParams.get("index"));
  const [up] = await db
    .select()
    .from(fileUploads)
    .where(and(eq(fileUploads.id, uploadId), eq(fileUploads.ownerId, user.id)));

  if (!up) throw new HttpError(404, "بارگذاری یافت نشد.");
  if (up.status !== "uploading") throw new HttpError(409, "این بارگذاری بسته شده است.");
  if (!Number.isInteger(idx) || idx < 0 || idx >= up.totalChunks) {
    throw new HttpError(400, "شماره قطعه نامعتبر است.");
  }

  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0 || buf.length > up.chunkSize + 1024) {
    throw new HttpError(400, "اندازه قطعه نامعتبر است.");
  }

  await db
    .insert(fileChunks)
    .values({ uploadId, chunkIndex: idx, data: buf, size: buf.length })
    .onConflictDoUpdate({
      target: [fileChunks.uploadId, fileChunks.chunkIndex],
      set: { data: buf, size: buf.length },
    });

  await db.execute(sql`
    UPDATE file_uploads
    SET uploaded_chunks = (
      SELECT COALESCE(array_agg(DISTINCT x ORDER BY x), '{}')
      FROM unnest(uploaded_chunks || ARRAY[${idx}]::integer[]) AS x
    ),
    updated_at = now()
    WHERE id = ${uploadId}
  `);

  return { ok: true, index: idx };
});
