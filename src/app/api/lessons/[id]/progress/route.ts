import { z } from "zod";
import { db } from "@/db";
import { lessonProgress } from "@/db/schema";
import { handler, needUser, readJson } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";

const schema = z.object({
  scrollPct: z.number().int().min(0).max(100).optional(),
  bookmarked: z.boolean().optional(),
});

export const POST = handler<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const user = await needUser();
  await ensureUpgradedSchema();
  const lessonId = Number((await ctx.params).id);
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
  return { ok: true };
});
