import { asc, desc } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { announcements, type AnnouncementBlock } from "@/db/schema";
import { handler, needPerm, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { invalidatePublicHomeCache } from "@/lib/settings";

const blockSchema: z.ZodType<AnnouncementBlock> = z.object({
  id: z.string(),
  type: z.enum(["text", "heading", "image", "video", "link", "button", "callout", "divider"]),
  text: z.string().optional(),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  color: z.string().optional(),
  bgColor: z.string().optional(),
  fontSize: z.enum(["sm", "md", "lg", "xl"]).optional(),
  fontWeight: z.enum(["normal", "bold", "extrabold"]).optional(),
  align: z.enum(["start", "center", "end"]).optional(),
  url: z.string().optional(),
  label: z.string().optional(),
  size: z.enum(["sm", "md", "lg", "full"]).optional(),
  tone: z.enum(["brand", "info", "ok", "warn", "danger"]).optional(),
  space: z.enum(["sm", "md", "lg"]).optional(),
});

export const announcementPayloadSchema = z.object({
  title: z.string().max(300).optional().nullable(),
  body: z.string().max(30000).optional().nullable(),
  link: z.string().max(2000).optional().nullable(),
  imageUrl: z.string().max(2000).optional().nullable(),
  coverImageUrl: z.string().max(2000).optional().nullable(),
  blocks: z.array(blockSchema).optional(),
  sortOrder: z.number().int().optional(),
  active: z.boolean().optional(),
  startsAt: z.string().optional().nullable(),
  endsAt: z.string().optional().nullable(),
  audience: z.enum(["all", "students", "staff"]).optional(),
  pinned: z.boolean().optional(),
  showOnDashboard: z.boolean().optional(),
  status: z.enum(["draft", "published", "archived"]).optional(),
});

export const GET = handler(async () => {
  await needPerm("announcements");
  await ensureUpgradedSchema();
  const rows = await db
    .select()
    .from(announcements)
    .orderBy(asc(announcements.sortOrder), desc(announcements.createdAt))
    .limit(200);
  return { items: rows };
});

export const POST = handler(async (req) => {
  const user = await needPerm("announcements");
  await ensureUpgradedSchema();
  const b = announcementPayloadSchema.parse(await readJson(req));
  const [row] = await db
    .insert(announcements)
    .values({
      title: b.title ?? "",
      body: b.body ?? "",
      link: b.link || null,
      imageUrl: b.imageUrl || null,
      coverImageUrl: b.coverImageUrl || null,
      blocks: b.blocks ?? [],
      sortOrder: b.sortOrder ?? 0,
      active: b.active ?? true,
      startsAt: b.startsAt ? new Date(b.startsAt) : null,
      endsAt: b.endsAt ? new Date(b.endsAt) : null,
      audience: b.audience ?? "all",
      pinned: b.pinned ?? false,
      showOnDashboard: b.showOnDashboard ?? false,
      status: b.status ?? "draft",
    })
    .returning();
  invalidatePublicHomeCache();
  await logAudit({ user, action: "announcements.create", entity: "announcements", entityId: row.id });
  return { item: row };
});
