import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { lessons } from "@/db/schema";
import { handler, HttpError, needPerm, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { ensureUpgradedSchema } from "@/lib/migrate";

const schema = z.object({
  id: z.number().int().optional().nullable(),
  subjectId: z.number().int().positive().nullable().optional(),
  grade: z.string().max(40).optional(),
  chapter: z.string().max(120).optional().nullable(),
  topic: z.string().max(120).optional().nullable(),
  title: z.string().trim().min(1).max(240),
  summary: z.string().max(600).optional().nullable(),
  body: z.string().max(100000).optional(),
  imageUrl: z.string().max(2000).optional().nullable(),
  videoUrl: z.string().max(2000).optional().nullable(),
  readMinutes: z.number().int().min(1).max(180).optional(),
  status: z.enum(["draft", "review", "scheduled", "published", "archived"]).optional(),
});

export const GET = handler(async () => {
  await needPerm("lessons");
  await ensureUpgradedSchema();
  const items = await db.select().from(lessons).orderBy(desc(lessons.updatedAt)).limit(200);
  return { items };
});

export const POST = handler(async (req) => {
  const user = await needPerm("lessons");
  await ensureUpgradedSchema();
  const b = schema.parse(await readJson(req));
  const st = b.status ?? "draft";
  if (b.id) {
    const [row] = await db.update(lessons).set({
      subjectId: b.subjectId ?? null,
      grade: b.grade ?? "نهم",
      chapter: b.chapter ?? null,
      topic: b.topic ?? null,
      title: b.title,
      summary: b.summary ?? null,
      body: b.body ?? "",
      imageUrl: b.imageUrl ?? null,
      videoUrl: b.videoUrl ?? null,
      readMinutes: b.readMinutes ?? 5,
      status: st,
      publishedAt: st === "published" ? new Date() : null,
      updatedAt: new Date(),
    }).where(eq(lessons.id, b.id)).returning();
    if (!row) throw new HttpError(404, "درس‌نامه یافت نشد.");
    await logAudit({ user, action: "lessons.update", entity: "lessons", entityId: row.id });
    return { item: row };
  }

  const [row] = await db.insert(lessons).values({
    subjectId: b.subjectId ?? null,
    grade: b.grade ?? "نهم",
    chapter: b.chapter ?? null,
    topic: b.topic ?? null,
    title: b.title,
    summary: b.summary ?? null,
    body: b.body ?? "",
    imageUrl: b.imageUrl ?? null,
    videoUrl: b.videoUrl ?? null,
    readMinutes: b.readMinutes ?? 5,
    authorId: user.id,
    authorName: user.name,
    status: st,
    publishedAt: st === "published" ? new Date() : null,
  }).returning();
  await logAudit({ user, action: "lessons.create", entity: "lessons", entityId: row.id });
  return { item: row };
});

export const DELETE = handler(async (req) => {
  const user = await needPerm("lessons");
  await ensureUpgradedSchema();
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id)) throw new HttpError(400, "شناسه نامعتبر است.");
  await db.delete(lessons).where(eq(lessons.id, id));
  await logAudit({ user, action: "lessons.delete", entity: "lessons", entityId: id });
  return { ok: true };
});
