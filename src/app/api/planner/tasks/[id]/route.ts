import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { studyTasks } from "@/db/schema";
import { handler, HttpError, needUser, readJson } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { checkBadges } from "@/lib/points";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  done: z.boolean().optional(),
  title: z.string().trim().min(2).max(160).optional(),
  plannedMinutes: z.number().int().min(5).max(360).optional(),
  priority: z.enum(["low", "normal", "high"]).optional(),
});

export const PATCH = handler<Ctx>(async (req, ctx) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "شناسه نامعتبر");
  const b = patchSchema.parse(await readJson(req));
  const set: Partial<typeof studyTasks.$inferInsert> = {};
  if (b.done !== undefined) {
    set.done = b.done;
    set.doneAt = b.done ? new Date() : null;
  }
  if (b.title !== undefined) set.title = b.title;
  if (b.plannedMinutes !== undefined) set.plannedMinutes = b.plannedMinutes;
  if (b.priority !== undefined) set.priority = b.priority;

  const [row] = await db
    .update(studyTasks)
    .set(set)
    .where(and(eq(studyTasks.id, id), eq(studyTasks.userId, user.id)))
    .returning();
  if (!row) throw new HttpError(404, "مورد یافت نشد.");
  if (b.done) await checkBadges(user.id);
  return { row };
});

export const DELETE = handler<Ctx>(async (_req, ctx) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "شناسه نامعتبر");
  const [row] = await db
    .delete(studyTasks)
    .where(and(eq(studyTasks.id, id), eq(studyTasks.userId, user.id)))
    .returning({ id: studyTasks.id });
  if (!row) throw new HttpError(404, "مورد یافت نشد.");
  return { ok: true };
});
