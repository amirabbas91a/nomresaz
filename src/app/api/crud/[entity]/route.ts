import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { subjects } from "@/db/schema";
import { handler, HttpError, needPerm, readJson } from "@/lib/api";
import { getEntity, parseEntityInput, TABLES } from "@/lib/entity-server";
import { logAudit } from "@/lib/audit";
import { ensureTipsSchema } from "@/lib/tips-schema";
import { invalidatePublicHomeCache, invalidateSubjectsCache } from "@/lib/settings";

type Ctx = { params: Promise<{ entity: string }> };

const HOME_ENTITIES = new Set(["assignments", "announcements", "events", "contests", "programs", "ads", "library"]);

export const GET = handler<Ctx>(async (_req, ctx) => {
  const { entity } = await ctx.params;
  const meta = getEntity(entity);
  await needPerm(meta.perm);
  await ensureTipsSchema();
  const t = TABLES[entity];
  const rows = await db.select().from(t).orderBy(desc(t.id)).limit(500);
  const subs = await db.select({ id: subjects.id, name: subjects.name }).from(subjects).orderBy(asc(subjects.sortOrder));
  return { rows, subjects: subs };
});

export const POST = handler<Ctx>(async (req, ctx) => {
  const { entity } = await ctx.params;
  const meta = getEntity(entity);
  const user = await needPerm(meta.perm);
  await ensureTipsSchema();
  if (meta.canCreate === false) throw new HttpError(405, "ایجاد رکورد برای این بخش مجاز نیست.");
  const data = parseEntityInput(meta, await readJson(req), false);
  const t = TABLES[entity];
  if (entity === "library") data.publisherId = user.id;
  if (entity === "assignments" || entity === "contests") if ("createdBy" in t) data.createdBy = user.id;
  const [row] = (await db.insert(t).values(data).returning()) as Record<string, unknown>[];
  if (entity === "subjects") invalidateSubjectsCache();
  if (HOME_ENTITIES.has(entity)) invalidatePublicHomeCache();
  await logAudit({ user, action: `${entity}.create`, entity, entityId: String(row.id) });
  return { row };
});
