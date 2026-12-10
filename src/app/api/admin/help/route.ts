import { asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { files, fileUploads, helpGuides } from "@/db/schema";
import { handler, needPerm, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getSetting, setSetting } from "@/lib/settings";

const createSchema = z.object({
  title: z.string().trim().min(1, "عنوان را وارد کنید.").max(200),
  summary: z.string().max(600).optional().nullable(),
  body: z.string().max(50000).optional(),
  category: z.string().max(50).optional(),
  tags: z.array(z.string().max(40)).optional(),
  videoFileId: z.string().uuid().optional().nullable(),
  videoUrl: z.string().max(2000).optional().nullable(),
  thumbnailUrl: z.string().max(2000).optional().nullable(),
  durationSec: z.number().int().nonnegative().optional().nullable(),
  visibility: z.enum(["public", "auth", "staff"]).optional(),
  status: z.enum(["uploading", "processing", "ready", "published", "error", "archived"]).optional(),
  sortOrder: z.number().int().optional(),
});

export const GET = handler(async () => {
  await needPerm("help");
  await ensureUpgradedSchema();
  const [items, storageAgg, activeUploads, limits] = await Promise.all([
    db.select().from(helpGuides).orderBy(asc(helpGuides.sortOrder), desc(helpGuides.createdAt)).limit(200),
    db.select({ totalBytes: sql<number>`coalesce(sum(${files.size}), 0)::bigint` }).from(files),
    db.select().from(fileUploads).where(eq(fileUploads.status, "uploading")).orderBy(desc(fileUploads.createdAt)).limit(20),
    getSetting<{ maxFileMb?: number; quotaPerAdminMb?: number }>("upload_limits", {}),
  ]);
  return { items, totalBytes: Number(storageAgg[0]?.totalBytes ?? 0), activeUploads, limits };
});

export const POST = handler(async (req) => {
  const user = await needPerm("help");
  await ensureUpgradedSchema();
  const raw = await readJson(req);
  if (raw && typeof raw === "object" && "maxFileMb" in raw) {
    if (!user.isOwner) throw new Error("فقط مالک می‌تواند سهمیه را تغییر دهد.");
    const l = z.object({ maxFileMb: z.number().int().min(1).max(500), quotaPerAdminMb: z.number().int().min(10).max(10000) }).parse(raw);
    await setSetting("upload_limits", l);
    await logAudit({ user, action: "help.limits.update", entity: "settings", entityId: "upload_limits" });
    return { ok: true };
  }

  const b = createSchema.parse(raw);
  const [item] = await db
    .insert(helpGuides)
    .values({
      title: b.title,
      summary: b.summary ?? null,
      body: b.body ?? "",
      category: b.category ?? "start",
      tags: b.tags ?? [],
      videoFileId: b.videoFileId ?? null,
      videoUrl: b.videoUrl ?? null,
      thumbnailUrl: b.thumbnailUrl ?? null,
      durationSec: b.durationSec ?? null,
      visibility: b.visibility ?? "public",
      status: b.status ?? "draft",
      sortOrder: b.sortOrder ?? 0,
      authorId: user.id,
    })
    .returning();
  await logAudit({ user, action: "help.create", entity: "help_guides", entityId: item.id });
  return { item };
});
