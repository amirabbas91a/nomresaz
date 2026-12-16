import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { studyTasks, subjects } from "@/db/schema";
import { handler, needUser, readJson } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const dynamic = "force-dynamic";

export const GET = handler(async (req) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  const date = new URL(req.url).searchParams.get("date")?.trim();
  const conds = [eq(studyTasks.userId, user.id)];
  if (date && /^\d{4}\/\d{2}\/\d{2}$/.test(date)) conds.push(eq(studyTasks.planDate, date));
  const rows = await db
    .select({
      id: studyTasks.id,
      title: studyTasks.title,
      planDate: studyTasks.planDate,
      plannedMinutes: studyTasks.plannedMinutes,
      priority: studyTasks.priority,
      done: studyTasks.done,
      subjectId: studyTasks.subjectId,
      subjectName: subjects.name,
    })
    .from(studyTasks)
    .leftJoin(subjects, eq(subjects.id, studyTasks.subjectId))
    .where(and(...conds))
    .orderBy(asc(studyTasks.done), desc(studyTasks.id))
    .limit(200);
  return { rows };
});

const createSchema = z.object({
  title: z.string().trim().min(2, "عنوان برنامه را وارد کنید.").max(160),
  planDate: z.string().regex(/^\d{4}\/\d{2}\/\d{2}$/, "تاریخ نامعتبر است."),
  subjectId: z.number().int().positive().nullable().optional(),
  plannedMinutes: z.number().int().min(5).max(360).default(30),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
});

export const POST = handler(async (req) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  const b = createSchema.parse(await readJson(req));
  const [row] = await db
    .insert(studyTasks)
    .values({
      userId: user.id,
      title: b.title,
      planDate: b.planDate,
      subjectId: b.subjectId ?? null,
      plannedMinutes: b.plannedMinutes,
      priority: b.priority,
    })
    .returning();
  return { row };
});
