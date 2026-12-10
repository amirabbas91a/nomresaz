import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { helpGuides } from "@/db/schema";
import { handler, HttpError, needPerm, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { ensureUpgradedSchema } from "@/lib/migrate";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  summary: z.string().max(600).nullable().optional(),
  body: z.string().max(50000).optional(),
  category: z.string().max(50).optional(),
  tags: z.array(z.string().max(40)).optional(),
  videoFileId: z.string().uuid().nullable().optional(),
  videoUrl: z.string().max(2000).nullable().optional(),
  thumbnailUrl: z.string().max(2000).nullable().optional(),
  durationSec: z.number().int().nonnegative().nullable().optional(),
  visibility: z.enum(["public", "auth", "staff"]).optional(),
  status: z.enum(["uploading", "processing", "ready", "published", "error", "archived"]).optional(),
  sortOrder: z.number().int().optional(),
});

export const PATCH = handler<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const user = await needPerm("help");
  await ensureUpgradedSchema();
  const id = Number((await ctx.params).id);
  const b = patchSchema.parse(await readJson(req));
  const [item] = await db.update(helpGuides).set({ ...b, updatedAt: new Date() }).where(eq(helpGuides.id, id)).returning();
  if (!item) throw new HttpError(404, "راهنما یافت نشد.");
  await logAudit({ user, action: "help.update", entity: "help_guides", entityId: id });
  return { item };
});

export const DELETE = handler<{ params: Promise<{ id: string }> }>(async (_req, ctx) => {
  const user = await needPerm("help");
  await ensureUpgradedSchema();
  const id = Number((await ctx.params).id);
  await db.delete(helpGuides).where(eq(helpGuides.id, id));
  await logAudit({ user, action: "help.delete", entity: "help_guides", entityId: id });
  return { ok: true };
});
