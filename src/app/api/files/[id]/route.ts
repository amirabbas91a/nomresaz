import { and, eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { assignments, fileChunks, files, fileUploads, helpGuides, notebooks, resources } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { HttpError, handler } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getTelegramFileStream } from "@/lib/telegram";

type Ctx = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";

export const GET = handler<Ctx>(async (req, ctx) => {
  await ensureUpgradedSchema();
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "یافت نشد.");
  const [f] = await db.select().from(files).where(eq(files.id, id));
  if (!f) throw new HttpError(404, "یافت نشد.");

  if (!f.isPublic) {
    const user = await getCurrentUser();
    if (!user) throw new HttpError(401, "برای دسترسی وارد شوید.");
    let allowed = user.permissions.length > 0 || f.ownerId === user.id;
    if (!allowed) {
      const [r] = await db.select({ id: resources.id }).from(resources).where(and(eq(resources.fileId, id), eq(resources.status, "published"))).limit(1);
      const [a] = await db.select({ id: assignments.id }).from(assignments).where(and(eq(assignments.fileId, id), eq(assignments.status, "active"))).limit(1);
      const [n] = await db.select({ id: notebooks.id }).from(notebooks).where(and(eq(notebooks.docxFileId, id), eq(notebooks.status, "published"))).limit(1);
      const [h] = await db
        .select({ id: helpGuides.id })
        .from(helpGuides)
        .where(and(eq(helpGuides.videoFileId, id), eq(helpGuides.status, "published"), or(eq(helpGuides.visibility, "public"), eq(helpGuides.visibility, "auth"))))
        .limit(1);
      allowed = !!(r || a || n || h);
    }
    if (!allowed) throw new HttpError(403, "دسترسی به این فایل مجاز نیست.");
  }

  const url = new URL(req.url);
  const download = url.searchParams.get("dl") === "1";
  if (download) {
    await db.update(resources).set({ downloads: sql`${resources.downloads} + 1` }).where(or(eq(resources.fileId, id)));
  }
  const inline = !download && (f.mime.startsWith("image/") || f.mime === "application/pdf" || f.mime.startsWith("audio/") || f.mime.startsWith("video/"));

  const baseHeaders: Record<string, string> = {
    "Content-Type": f.mime,
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
    "Cache-Control": f.isPublic ? "public, max-age=3600" : "private, max-age=0",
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

    // If small or single range, stream chunks sequentially via ReadableStream
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for (let idx = firstIdx; idx <= lastIdx; idx++) {
            const [c] = await db
              .select({ data: fileChunks.data })
              .from(fileChunks)
              .where(and(eq(fileChunks.uploadId, uploadId), eq(fileChunks.chunkIndex, idx)));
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
      const tgRes = await getTelegramFileStream(f.telegramFileId);
      return new Response(tgRes.body, { headers: { ...baseHeaders, "Content-Length": String(f.size) } });
    } catch (err) {
      console.error("Failed to stream from Telegram:", err);
      if (!f.data) throw new HttpError(500, "خطا در دریافت فایل از تلگرام.");
    }
  }

  if (!f.data) throw new HttpError(404, "محتوای فایل موجود نیست.");

  const rangeHeader = req.headers.get("range");
  if (rangeHeader) {
    const m = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
    if (m) {
      const start = Number(m[1]);
      const end = m[2] ? Math.min(Number(m[2]), f.data.length - 1) : f.data.length - 1;
      if (start >= f.data.length || start > end) {
        return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${f.data.length}` } });
      }
      return new Response(new Uint8Array(f.data.subarray(start, end + 1)), {
        status: 206,
        headers: {
          ...baseHeaders,
          "Content-Length": String(end - start + 1),
          "Content-Range": `bytes ${start}-${end}/${f.data.length}`,
        },
      });
    }
  }

  return new Response(new Uint8Array(f.data), { headers: { ...baseHeaders, "Content-Length": String(f.size) } });
});
