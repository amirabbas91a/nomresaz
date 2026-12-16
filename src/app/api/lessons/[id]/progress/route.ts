import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { lessonProgress, lessons } from "@/db/schema";
import { handler, HttpError, needUser, readJson } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { awardPoints, checkBadges } from "@/lib/points";

const schema = z.object({
  scrollPct: z.number().int().min(0).max(100).optional(),
  bookmarked: z.boolean().optional(),
});

export const POST = handler<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const user = await needUser();
  await ensureUpgradedSchema();
  const lessonId = Number((await ctx.params).id);
  if (!Number.isInteger(lessonId) || lessonId <= 0) throw new HttpError(400, "شناسه نامعتبر");
  const [lesson] = await db.select({ id: lessons.id, title: lessons.title }).from(lessons).where(eq(lessons.id, lessonId));
  if (!lesson) throw new HttpError(404, "درس‌نامه یافت نشد.");
  const b = schema.parse(await readJson(req));

  await db
    .insert(lessonProgress)
    .values({
      userId: user.id,
      lessonId,
      scrollPct: b.scrollPct ?? 0,
      bookmarked: b.bookmarked ?? false,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [lessonProgress.userId, lessonProgress.lessonId],
      set: {
        ...(b.scrollPct !== undefined ? { scrollPct: b.scrollPct } : {}),
        ...(b.bookmarked !== undefined ? { bookmarked: b.bookmarked } : {}),
        updatedAt: new Date(),
      },
    });

  if (b.scrollPct !== undefined && b.scrollPct >= 95) {
    await awardPoints({ userId: user.id, kind: "lesson", refId: lessonId, points: 5, reason: `مطالعه کامل «${lesson.title}»` });
    await checkBadges(user.id);
  }
  return { ok: true };
});
