import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { subjects, tipChapters, tips } from "@/db/schema";
import { handler, HttpError, needPerm, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { invalidateSubjectsCache } from "@/lib/settings";
import { ensureTipsSchema } from "@/lib/tips-schema";

// Admin management for «نکته‌های درسی»: subjects' icon/image, book lessons
// (tip_chapters) and tips (including PDF-import drafts awaiting approval).
export const GET = handler(async () => {
  await needPerm("subjects");
  await ensureTipsSchema();
  const [subs, chapters, tipRows] = await Promise.all([
    db.select().from(subjects).orderBy(asc(subjects.sortOrder), asc(subjects.id)),
    db.select().from(tipChapters).orderBy(asc(tipChapters.subjectId), asc(tipChapters.sortOrder), asc(tipChapters.number)),
    db.select().from(tips).orderBy(desc(tips.createdAt)).limit(1000),
  ]);
  return { subjects: subs, chapters, tips: tipRows };
});

const iconSchema = z.string().trim().max(16).nullable().optional();
const chapterInput = z.object({
  subjectId: z.coerce.number().int().positive(),
  number: z.coerce.number().int().min(0).max(999),
  title: z.string().trim().min(1, "عنوان درس کتاب الزامی است.").max(300),
  icon: iconSchema,
  sortOrder: z.coerce.number().int().min(0).max(100000).optional(),
  active: z.boolean().optional(),
});
const tipInput = z.object({
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  chapterId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1, "عنوان نکته الزامی است.").max(300),
  body: z.string().trim().min(1, "متن نکته الزامی است.").max(20000),
  topic: z.string().trim().max(300).nullable().optional(),
  icon: iconSchema,
  sortOrder: z.coerce.number().int().min(0).max(100000).optional(),
  status: z.enum(["draft", "published"]).optional(),
});

function cleanIcon(v: string | null | undefined) {
  return v?.trim() ? v.trim() : null;
}

/** A tip's book lesson decides its subject, so the two can never disagree. */
async function subjectForChapter(chapterId: number | null | undefined) {
  if (!chapterId) return undefined;
  const [chapter] = await db
    .select({ subjectId: tipChapters.subjectId })
    .from(tipChapters)
    .where(eq(tipChapters.id, chapterId));
  if (!chapter) throw new HttpError(400, "درس کتاب انتخاب‌شده یافت نشد.");
  return chapter.subjectId;
}

export const POST = handler(async (req) => {
  const user = await needPerm("subjects");
  await ensureTipsSchema();
  const body = (await readJson(req)) as { action?: string; id?: number; ids?: number[] } & Record<string, unknown>;
  const action = body.action ?? "";
  const id = Number(body.id);
  const needId = () => {
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "شناسه نامعتبر است.");
    return id;
  };

  switch (action) {
    case "subject.update": {
      const input = z
        .object({
          icon: iconSchema,
          imageUrl: z
            .string()
            .trim()
            .max(500)
            .refine((v) => v === "" || /^https?:\/\//i.test(v) || v.startsWith("/api/files/"), "نشانی تصویر نامعتبر است.")
            .nullable()
            .optional(),
        })
        .parse(body);
      const [row] = await db
        .update(subjects)
        .set({ icon: cleanIcon(input.icon), imageUrl: input.imageUrl?.trim() ? input.imageUrl.trim() : null })
        .where(eq(subjects.id, needId()))
        .returning();
      if (!row) throw new HttpError(404, "درس یافت نشد.");
      invalidateSubjectsCache();
      await logAudit({ user, action: "tips.subject.update", entity: "subjects", entityId: String(row.id) });
      return { row };
    }
    case "chapter.create": {
      const input = chapterInput.parse(body);
      const [row] = await db
        .insert(tipChapters)
        .values({ ...input, icon: cleanIcon(input.icon), sortOrder: input.sortOrder ?? input.number })
        .returning();
      await logAudit({ user, action: "tips.chapter.create", entity: "tip_chapters", entityId: String(row.id) });
      return { row };
    }
    case "chapter.update": {
      const input = chapterInput.partial().parse(body);
      const [row] = await db
        .update(tipChapters)
        .set({ ...input, ...(input.icon !== undefined ? { icon: cleanIcon(input.icon) } : {}) })
        .where(eq(tipChapters.id, needId()))
        .returning();
      if (!row) throw new HttpError(404, "درس کتاب یافت نشد.");
      await logAudit({ user, action: "tips.chapter.update", entity: "tip_chapters", entityId: String(row.id) });
      return { row };
    }
    case "chapter.delete": {
      const [row] = await db.delete(tipChapters).where(eq(tipChapters.id, needId())).returning();
      if (!row) throw new HttpError(404, "درس کتاب یافت نشد.");
      await logAudit({ user, action: "tips.chapter.delete", entity: "tip_chapters", entityId: String(row.id) });
      return { ok: true };
    }
    case "tip.create": {
      const input = tipInput.parse(body);
      const chapterSubject = await subjectForChapter(input.chapterId);
      const [row] = await db
        .insert(tips)
        .values({
          ...input,
          subjectId: chapterSubject !== undefined ? chapterSubject : (input.subjectId ?? null),
          chapterId: input.chapterId ?? null,
          topic: input.topic?.trim() ? input.topic.trim() : null,
          icon: cleanIcon(input.icon),
          status: input.status ?? "published",
        })
        .returning();
      await logAudit({ user, action: "tips.tip.create", entity: "tips", entityId: String(row.id) });
      return { row };
    }
    case "tip.update": {
      const input = tipInput.partial().parse(body);
      const chapterSubject = await subjectForChapter(input.chapterId);
      const [row] = await db
        .update(tips)
        .set({
          ...input,
          ...(chapterSubject !== undefined ? { subjectId: chapterSubject } : {}),
          ...(input.topic !== undefined ? { topic: input.topic?.trim() ? input.topic.trim() : null } : {}),
          ...(input.icon !== undefined ? { icon: cleanIcon(input.icon) } : {}),
        })
        .where(eq(tips.id, needId()))
        .returning();
      if (!row) throw new HttpError(404, "نکته یافت نشد.");
      await logAudit({ user, action: "tips.tip.update", entity: "tips", entityId: String(row.id) });
      return { row };
    }
    case "tip.delete": {
      const [row] = await db.delete(tips).where(eq(tips.id, needId())).returning();
      if (!row) throw new HttpError(404, "نکته یافت نشد.");
      await logAudit({ user, action: "tips.tip.delete", entity: "tips", entityId: String(row.id) });
      return { ok: true };
    }
    case "tips.publish": {
      // Approve selected drafts (e.g. after PDF import review).
      const ids = (body.ids ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500);
      if (ids.length === 0) throw new HttpError(400, "نکته‌ای انتخاب نشده است.");
      let published = 0;
      for (const tipId of ids) {
        const rows = await db.update(tips).set({ status: "published" }).where(eq(tips.id, tipId)).returning({ id: tips.id });
        published += rows.length;
      }
      await logAudit({ user, action: "tips.publish", entity: "tips", entityId: ids.join(",") });
      return { ok: true, published };
    }
    default:
      throw new HttpError(400, "عملیات نامعتبر است.");
  }
});
