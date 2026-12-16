import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { studyLogs, users } from "@/db/schema";
import { handler, needUser, rateLimit, readJson } from "@/lib/api";
import { todayJalaliString } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { checkBadges } from "@/lib/points";

const logSchema = z.object({
  minutes: z.number().int().min(1).max(360),
  subjectId: z.number().int().positive().nullable().optional(),
  note: z.string().trim().max(240).optional(),
  logDate: z.string().regex(/^\d{4}\/\d{2}\/\d{2}$/).optional(),
});

export const POST = handler(async (req) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  rateLimit(`studylog:${user.id}`, 30, 60 * 60_000);
  const b = logSchema.parse(await readJson(req));
  const [row] = await db
    .insert(studyLogs)
    .values({
      userId: user.id,
      subjectId: b.subjectId ?? null,
      minutes: b.minutes,
      note: b.note || null,
      logDate: b.logDate || todayJalaliString(),
    })
    .returning();
  await checkBadges(user.id);
  return { row };
});

const goalSchema = z.object({
  dailyGoalMin: z.number().int().min(10).max(720),
});

export const PATCH = handler(async (req) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  const { dailyGoalMin } = goalSchema.parse(await readJson(req));
  const [cur] = await db.select({ privacy: users.privacy }).from(users).where(eq(users.id, user.id));
  await db
    .update(users)
    .set({ privacy: { ...(cur?.privacy ?? {}), dailyGoalMin } })
    .where(eq(users.id, user.id));
  return { ok: true, dailyGoalMin };
});
