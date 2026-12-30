import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { tipProgress, tips } from "@/db/schema";
import { handler, HttpError, needFeature, needUser, readJson } from "@/lib/api";
import { ensureTipsSchema } from "@/lib/tips-schema";

type Ctx = { params: Promise<{ id: string }> };

// Mark / unmark a tip as «مطالعه شد» for the signed-in student. Persisted in
// tip_progress, so it survives re-login and is separate per student.
export const POST = handler<Ctx>(async (req, ctx) => {
  const user = await needUser();
  await needFeature("tips");
  await ensureTipsSchema();
  const { id } = await ctx.params;
  const tipId = Number(id);
  if (!Number.isInteger(tipId) || tipId <= 0) throw new HttpError(400, "شناسه نکته نامعتبر است.");
  const body = (await readJson(req)) as { studied?: unknown };
  const studied = body?.studied === true;

  const [tip] = await db
    .select({ id: tips.id })
    .from(tips)
    .where(and(eq(tips.id, tipId), eq(tips.status, "published")));
  if (!tip) throw new HttpError(404, "نکته یافت نشد.");

  if (studied) {
    await db
      .insert(tipProgress)
      .values({ userId: user.id, tipId })
      .onConflictDoNothing();
  } else {
    await db
      .delete(tipProgress)
      .where(and(eq(tipProgress.userId, user.id), eq(tipProgress.tipId, tipId)));
  }
  return { ok: true, studied };
});
