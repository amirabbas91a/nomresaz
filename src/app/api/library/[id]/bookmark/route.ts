import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { resourceBookmarks, resources } from "@/db/schema";
import { handler, HttpError, needFeature, needUser } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const POST = handler<{ params: Promise<{ id: string }> }>(async (_req, ctx) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  await needFeature("library");
  const resourceId = Number((await ctx.params).id);
  if (!Number.isInteger(resourceId) || resourceId <= 0) throw new HttpError(400, "شناسه نامعتبر");
  const [exists] = await db.select({ id: resources.id }).from(resources).where(eq(resources.id, resourceId));
  if (!exists) throw new HttpError(404, "منبع یافت نشد.");

  const [cur] = await db
    .select({ resourceId: resourceBookmarks.resourceId })
    .from(resourceBookmarks)
    .where(and(eq(resourceBookmarks.userId, user.id), eq(resourceBookmarks.resourceId, resourceId)));
  if (cur) {
    await db.delete(resourceBookmarks).where(and(eq(resourceBookmarks.userId, user.id), eq(resourceBookmarks.resourceId, resourceId)));
    return { bookmarked: false };
  }
  await db.insert(resourceBookmarks).values({ userId: user.id, resourceId }).onConflictDoNothing();
  return { bookmarked: true };
});
