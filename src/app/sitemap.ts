import type { MetadataRoute } from "next";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { pages } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://nomresaz.cv";
  const now = new Date();
  const items: MetadataRoute.Sitemap = [
    { url: base, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${base}/football`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${base}/help`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/login`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/register`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
  ];

  try {
    const pubPages = await db
      .select({ slug: pages.slug, updatedAt: pages.updatedAt })
      .from(pages)
      .where(and(eq(pages.status, "published"), eq(pages.accessLevel, "public")))
      .limit(200);
    for (const p of pubPages) {
      items.push({
        url: `${base}/p/${encodeURIComponent(p.slug)}`,
        lastModified: p.updatedAt ?? now,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
  } catch {
    // Fallback to core static entries if DB is unavailable at crawl time
  }

  return items;
}
