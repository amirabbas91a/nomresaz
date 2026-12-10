import { z } from "zod";
import { db } from "@/db";
import { libraryProgress } from "@/db/schema";
import { handler, needUser, readJson } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const POST = handler<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const user = await needUser();
  await ensureUpgradedSchema();
  const resourceId = Number((await ctx.params).id);
  const { lastPage } = z.object({ lastPage: z.number().int().min(1).max(5000) }).parse(await readJson(req));

  await db
    .insert(libraryProgress)
    .values({ userId: user.id, resourceId, lastPage, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [libraryProgress.userId, libraryProgress.resourceId],
      set: { lastPage, updatedAt: new Date() },
    });

  return { ok: true };
});
