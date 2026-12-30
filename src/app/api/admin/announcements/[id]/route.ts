import { eq } from "drizzle-orm";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { handler, HttpError, needPerm, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { invalidatePublicHomeCache } from "@/lib/settings";
import { announcementPayloadSchema } from "../route";

export const GET = handler<{ params: Promise<{ id: string }> }>(async (_req, ctx) => {
  await needPerm("announcements");
  await ensureUpgradedSchema();
  const id = Number((await ctx.params).id);
  const [row] = await db.select().from(announcements).where(eq(announcements.id, id));
  if (!row) throw new HttpError(404, "اطلاعیه یافت نشد.");
  return { item: row };
});

export const PUT = handler<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const user = await needPerm("announcements");
  await ensureUpgradedSchema();
  const id = Number((await ctx.params).id);
  const b = announcementPayloadSchema.parse(await readJson(req));

  const patch: Record<string, unknown> = {};
  if (b.title !== undefined) patch.title = b.title ?? "";
  if (b.body !== undefined) patch.body = b.body ?? "";
  if (b.link !== undefined) patch.link = b.link || null;
  if (b.imageUrl !== undefined) patch.imageUrl = b.imageUrl || null;
  if (b.coverImageUrl !== undefined) patch.coverImageUrl = b.coverImageUrl || null;
  if (b.blocks !== undefined) patch.blocks = b.blocks;
  if (b.sortOrder !== undefined) patch.sortOrder = b.sortOrder;
  if (b.active !== undefined) patch.active = b.active;
  if (b.startsAt !== undefined) patch.startsAt = b.startsAt ? new Date(b.startsAt) : null;
  if (b.endsAt !== undefined) patch.endsAt = b.endsAt ? new Date(b.endsAt) : null;
  if (b.audience !== undefined) patch.audience = b.audience;
  if (b.pinned !== undefined) patch.pinned = b.pinned;
  if (b.showOnDashboard !== undefined) patch.showOnDashboard = b.showOnDashboard;
  if (b.status !== undefined) patch.status = b.status;

  const [row] = await db.update(announcements).set(patch).where(eq(announcements.id, id)).returning();
  if (!row) throw new HttpError(404, "اطلاعیه یافت نشد.");
  invalidatePublicHomeCache();
  await logAudit({ user, action: "announcements.update", entity: "announcements", entityId: id });
  return { item: row };
});

export const DELETE = handler<{ params: Promise<{ id: string }> }>(async (_req, ctx) => {
  const user = await needPerm("announcements");
  await ensureUpgradedSchema();
  const id = Number((await ctx.params).id);
  await db.delete(announcements).where(eq(announcements.id, id));
  invalidatePublicHomeCache();
  await logAudit({ user, action: "announcements.delete", entity: "announcements", entityId: id });
  return { ok: true };
});
