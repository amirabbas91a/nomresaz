import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { fileChunks, files, fileUploads, resources } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { HttpError, handler } from "@/lib/api";
import { getTelegramFileStream } from "@/lib/telegram";

type Ctx = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";

export const GET = handler<Ctx>(async (req, ctx) => {
  // ensureUpgradedSchema اینجا صدا زده نمی‌شود: هر درخواست Range فایل (pdf.js
  // ده‌ها درخواست می‌فرستد) نباید منتظر بررسی اسکیما بماند؛ صفحات آن را انجام می‌دهند.
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "یافت نشد.");
  // مشخصات فایل و کاربر هم‌زمان خوانده می‌شوند؛ هر درخواست Range نمایشگر
  // نباید دو رفت‌وبرگشت پشت سر هم به دیتابیس بزند.
  const [[f], user] = await Promise.all([
    db
      .select({
        id: files.id,
        name: files.name,
        mime: files.mime,
        size: files.size,
        isPublic: files.isPublic,
        ownerId: files.ownerId,
        telegramFileId: files.telegramFileId,
      })
      .from(files)
      .where(eq(files.id, id)),
    getCurrentUser(),
  ]);
  if (!f) throw new HttpError(404, "یافت نشد.");

  if (!f.isPublic) {
    if (!user) throw new HttpError(401, "برای دسترسی وارد شوید.");
    let allowed = user.permissions.length > 0 || f.ownerId === user.id;
    if (!allowed) {
      const authCheck = await db.execute<{ ok: boolean }>(sql`
        SELECT (
          EXISTS(SELECT 1 FROM resources WHERE file_id = ${id} AND status = 'published')
          OR EXISTS(SELECT 1 FROM assignments WHERE file_id = ${id} AND status = 'active')
          OR EXISTS(SELECT 1 FROM notebooks WHERE docx_file_id = ${id} AND status = 'published')
          OR EXISTS(SELECT 1 FROM lessons WHERE file_id = ${id} AND status = 'published')
          OR EXISTS(SELECT 1 FROM help_guides WHERE video_file_id = ${id} AND status = 'published' AND visibility IN ('public', 'auth'))
        ) AS ok
      `);
      allowed = !!authCheck.rows[0]?.ok;
    }
    if (!allowed) throw new HttpError(403, "دسترسی به این فایل مجاز نیست.");
  }

  const url = new URL(req.url);
  const download = url.searchParams.get("dl") === "1";
  if (download) {
    await db.update(resources).set({ downloads: sql`${resources.downloads} + 1` }).where(eq(resources.fileId, id));
  }
  const inline = !download && (f.mime.startsWith("image/") || f.mime === "application/pdf" || f.mime.startsWith("audio/") || f.mime.startsWith("video/"));

  const ext = f.name.includes(".") ? f.name.slice(f.name.lastIndexOf(".")) : "";
  const asciiName = `file${/^\.[A-Za-z0-9]{1,10}$/.test(ext) ? ext : ""}`;
  const baseHeaders: Record<string, string> = {
    "Content-Type": f.mime,
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
    // محتوای هر فایل با id ثابت است؛ کش طولانی یعنی مشاهده بعدی تقریباً فوری است.
    "Cache-Control": f.isPublic ? "public, max-age=31536000, immutable" : "private, max-age=604800, immutable",
    ETag: `"${f.id}-${f.size}"`,
  };

  // Chunk-backed streaming (supports HTTP 206 Range for video seeking & large PDFs)
  if (f.telegramFileId?.startsWith("chunks:")) {
    const uploadId = f.telegramFileId.slice("chunks:".length);
    const [up] = await db.select({ chunkSize: fileUploads.chunkSize }).from(fileUploads).where(eq(fileUploads.id, uploadId));
    const chunkSize = up?.chunkSize ?? 1048576;
    const rangeHeader = req.headers.get("range");
    const total = f.size;

    let start = 0;
    let end = Math.min(total - 1, chunkSize - 1);
    let status = 200;

    if (rangeHeader) {
      const m = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
      if (m) {
        start = Number(m[1]);
        end = m[2] ? Math.min(Number(m[2]), total - 1) : Math.min(start + chunkSize * 2 - 1, total - 1);
        if (start >= total || start > end) {
          return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
        }
        status = 206;
      }
    } else {
      end = total - 1;
    }

    const firstIdx = Math.floor(start / chunkSize);
    const lastIdx = Math.floor(end / chunkSize);

    const fetchChunk = async (idx: number) => {
      const [c] = await db
        .select({ data: fileChunks.data })
        .from(fileChunks)
        .where(and(eq(fileChunks.uploadId, uploadId), eq(fileChunks.chunkIndex, idx)));
      return c;
    };
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // تکه بعدی هم‌زمان با ارسال تکه فعلی از دیتابیس خوانده می‌شود (پایپ‌لاین)،
          // نه اینکه هر تکه منتظر تمام شدن قبلی بماند.
          let nextChunk = fetchChunk(firstIdx);
          for (let idx = firstIdx; idx <= lastIdx; idx++) {
            const c = await nextChunk;
            if (idx < lastIdx) nextChunk = fetchChunk(idx + 1);
            if (!c) {
              controller.error(new Error("Missing chunk"));
              return;
            }
            const chunkStartOffset = idx * chunkSize;
            const sliceStart = Math.max(0, start - chunkStartOffset);
            const sliceEnd = Math.min(c.data.length, end - chunkStartOffset + 1);
            if (sliceEnd > sliceStart) {
              controller.enqueue(new Uint8Array(c.data.subarray(sliceStart, sliceEnd)));
            }
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    const len = end - start + 1;
    const headers: Record<string, string> = {
      ...baseHeaders,
      "Content-Length": String(len),
    };
    if (status === 206) {
      headers["Content-Range"] = `bytes ${start}-${end}/${total}`;
    }
    return new Response(stream, { status, headers });
  }

  if (f.telegramFileId) {
    try {
      const tgRes = await getTelegramFileStream(f.telegramFileId, req.headers.get("range"));
      const headers: Record<string, string> = { ...baseHeaders };
      const upstreamLen = tgRes.headers.get("content-length");
      if (upstreamLen) headers["Content-Length"] = upstreamLen;
      const upstreamRange = tgRes.headers.get("content-range");
      if (tgRes.status === 206 && upstreamRange) headers["Content-Range"] = upstreamRange;
      return new Response(tgRes.body, { status: tgRes.status === 206 ? 206 : 200, headers });
    } catch (err) {
      console.error("Failed to stream from Telegram:", err);
    }
  }

  // فایل‌های blob: فقط برش خواسته‌شده از دیتابیس خوانده می‌شود، نه کل فایل در هر درخواست.
  const total = f.size;
  const rangeHeader = req.headers.get("range");
  if (rangeHeader && total > 0) {
    const m = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
    if (m) {
      const start = Number(m[1]);
      const end = m[2] ? Math.min(Number(m[2]), total - 1) : Math.min(start + 1024 * 1024 - 1, total - 1);
      if (start >= total || start > end) {
        return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
      }
      const len = end - start + 1;
      const rows = await db.execute<{ slice: Buffer }>(
        sql`SELECT substring(data from ${start + 1} for ${len}) AS slice FROM files WHERE id = ${id}`
      );
      const slice = rows.rows[0]?.slice;
      if (!slice) throw new HttpError(404, "محتوای فایل موجود نیست.");
      return new Response(new Uint8Array(slice), {
        status: 206,
        headers: {
          ...baseHeaders,
          "Content-Length": String(slice.length),
          "Content-Range": `bytes ${start}-${start + slice.length - 1}/${total}`,
        },
      });
    }
  }

  const [blobRow] = await db.select({ data: files.data }).from(files).where(eq(files.id, id));
  const data = blobRow?.data;
  if (!data) throw new HttpError(404, "محتوای فایل موجود نیست.");
  return new Response(new Uint8Array(data), { headers: { ...baseHeaders, "Content-Length": String(data.length) } });
});
