import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { assignmentDone, assignments } from "@/db/schema";
import { handler, HttpError, needFeature, needUser, readJson } from "@/lib/api";
import { awardPoints, checkBadges } from "@/lib/points";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const POST = handler<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const user = await needUser();
  await needFeature("assignments");
  await ensureUpgradedSchema();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "شناسه نامعتبر");
  const [exists] = await db.select({ id: assignments.id, title: assignments.title }).from(assignments).where(eq(assignments.id, id));
  if (!exists) throw new HttpError(404, "تکلیف یافت نشد.");

  const { done } = z.object({ done: z.boolean() }).parse(await readJson(req));
  if (done) {
    await db.insert(assignmentDone).values({ userId: user.id, assignmentId: id }).onConflictDoNothing();
    await awardPoints({ userId: user.id, kind: "assignment", refId: id, points: 5, reason: `تکمیل تکلیف «${exists.title}»` });
    await checkBadges(user.id);
  } else {
    await db.delete(assignmentDone).where(and(eq(assignmentDone.userId, user.id), eq(assignmentDone.assignmentId, id)));
  }
  return { ok: true };
});
