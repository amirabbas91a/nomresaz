import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { footballItems, footballLeagues, footballMatches } from "@/db/schema";
import { handler, HttpError, needPerm, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const GET = handler(async () => {
  await needPerm("football");
  await ensureUpgradedSchema();
  const [items, leagues, matches] = await Promise.all([
    db.select().from(footballItems).orderBy(desc(footballItems.createdAt)).limit(100),
    db.select().from(footballLeagues).orderBy(desc(footballLeagues.createdAt)).limit(50),
    db.select().from(footballMatches).orderBy(desc(footballMatches.updatedAt)).limit(100),
  ]);
  return { items, leagues, matches };
});

export const POST = handler(async (req) => {
  const user = await needPerm("football");
  await ensureUpgradedSchema();
  const raw = (await readJson(req)) as Record<string, unknown>;
  const entity = raw.entity as string;

  if (entity === "item") {
    const b = z.object({
      id: z.number().int().optional().nullable(),
      kind: z.enum(["news", "report", "video", "player", "analysis"]),
      title: z.string().trim().min(1).max(240),
      summary: z.string().max(600).optional().nullable(),
      body: z.string().max(50000).optional(),
      imageUrl: z.string().max(2000).optional().nullable(),
      videoUrl: z.string().max(2000).optional().nullable(),
      licenseNote: z.string().max(300).optional().nullable(),
      pinned: z.boolean().optional(),
      status: z.enum(["draft", "published", "archived"]).optional(),
    }).parse(raw);

    if (b.id) {
      const [row] = await db.update(footballItems).set({
        kind: b.kind, title: b.title, summary: b.summary ?? null, body: b.body ?? "",
        imageUrl: b.imageUrl ?? null, videoUrl: b.videoUrl ?? null, licenseNote: b.licenseNote ?? null,
        pinned: !!b.pinned, status: b.status ?? "published",
        publishedAt: b.status === "published" ? new Date() : null,
      }).where(eq(footballItems.id, b.id)).returning();
      if (!row) throw new HttpError(404, "مطلب یافت نشد.");
      await logAudit({ user, action: "football.item.update", entity: "football_items", entityId: row.id });
      return { item: row };
    }
    const [row] = await db.insert(footballItems).values({
      kind: b.kind, title: b.title, summary: b.summary ?? null, body: b.body ?? "",
      imageUrl: b.imageUrl ?? null, videoUrl: b.videoUrl ?? null, licenseNote: b.licenseNote ?? null,
      pinned: !!b.pinned, status: b.status ?? "published",
      publishedAt: b.status === "published" ? new Date() : null,
      authorName: user.name, createdBy: user.id,
    }).returning();
    await logAudit({ user, action: "football.item.create", entity: "football_items", entityId: row.id });
    return { item: row };
  }

  if (entity === "league") {
    const b = z.object({
      name: z.string().trim().min(1).max(160),
      season: z.string().max(40).optional(),
      description: z.string().max(1000).optional().nullable(),
      standings: z.array(z.object({
        team: z.string(), played: z.number().int(), won: z.number().int(), drawn: z.number().int(),
        lost: z.number().int(), gf: z.number().int(), ga: z.number().int(), points: z.number().int(),
      })).optional(),
    }).parse(raw);
    const [row] = await db.insert(footballLeagues).values({
      name: b.name, season: b.season ?? "۱۴۰۵", description: b.description ?? null, standings: b.standings ?? [],
    }).returning();
    await logAudit({ user, action: "football.league.create", entity: "football_leagues", entityId: row.id });
    return { item: row };
  }

  if (entity === "match") {
    const b = z.object({
      leagueId: z.number().int().nullable().optional(),
      homeTeam: z.string().trim().min(1).max(120),
      awayTeam: z.string().trim().min(1).max(120),
      homeScore: z.number().int().nullable().optional(),
      awayScore: z.number().int().nullable().optional(),
      matchAt: z.string().nullable().optional(),
      venue: z.string().max(160).optional().nullable(),
      status: z.enum(["scheduled", "live", "finished", "postponed"]).optional(),
      sourceNote: z.string().max(200).optional().nullable(),
    }).parse(raw);
    const [row] = await db.insert(footballMatches).values({
      leagueId: b.leagueId ?? null, homeTeam: b.homeTeam, awayTeam: b.awayTeam,
      homeScore: b.homeScore ?? null, awayScore: b.awayScore ?? null,
      matchAt: b.matchAt ? new Date(b.matchAt) : null, venue: b.venue ?? null,
      status: b.status ?? "scheduled", sourceNote: b.sourceNote ?? "ثبت دستی مدیریت",
    }).returning();
    await logAudit({ user, action: "football.match.create", entity: "football_matches", entityId: row.id });
    return { item: row };
  }

  throw new HttpError(400, "نوع نامعتبر است.");
});

export const DELETE = handler(async (req) => {
  const user = await needPerm("football");
  await ensureUpgradedSchema();
  const u = new URL(req.url);
  const entity = u.searchParams.get("entity");
  const id = Number(u.searchParams.get("id"));
  if (!Number.isInteger(id)) throw new HttpError(400, "شناسه نامعتبر است.");
  if (entity === "item") await db.delete(footballItems).where(eq(footballItems.id, id));
  else if (entity === "league") await db.delete(footballLeagues).where(eq(footballLeagues.id, id));
  else if (entity === "match") await db.delete(footballMatches).where(eq(footballMatches.id, id));
  else throw new HttpError(400, "نوع نامعتبر است.");
  await logAudit({ user, action: `football.${entity}.delete`, entity: `football_${entity}`, entityId: id });
  return { ok: true };
});
