import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { features, settings } from "@/db/schema";

export type HomeSection = { key: string; title: string; visible: boolean };

export const DEFAULT_HOME_SECTIONS: HomeSection[] = [
  { key: "programs", title: "برنامه‌های ویژه", visible: true },
  { key: "announcements", title: "اطلاعیه‌ها", visible: true },
  { key: "assignments", title: "تکالیف پیش‌رو", visible: true },
  { key: "exams", title: "آزمون‌های فعال", visible: true },
  { key: "surveys", title: "نظرسنجی‌ها", visible: true },
  { key: "resources", title: "منابع تازه", visible: true },
  { key: "notebooks", title: "نکته‌نامه‌ها", visible: true },
  { key: "events", title: "رویدادهای پیش‌رو", visible: true },
  { key: "contests", title: "مسابقات", visible: true },
  { key: "ads", title: "تبلیغات", visible: true },
  { key: "ayat", title: "زندگی با آیه‌ها", visible: true },
  { key: "bale", title: "کانال بله", visible: true },
];

export const SITE_DEFAULTS = {
  siteName: "نمره‌ساز",
  tagline: "پلتفرم هوشمند آموزشی پایه نهم",
  heroTitle: "نمره‌ات را هوشمندانه بساز",
  heroText: "نکته‌نامه، آزمون آنلاین، تکلیف و منابع درسی پایه نهم در یک‌جا؛ با دستیار هوشمند و رتبه‌بندی منصفانه.",
};

const TTL_MS = 30_000;
const settingsCache = new Map<string, { value: unknown; expires: number }>();
let disabledFeaturesCache: { keys: string[]; expires: number } | null = null;

export function invalidateFeaturesCache() {
  disabledFeaturesCache = null;
}

export const getSetting = cache(async <T>(key: string, fallback: T): Promise<T> => {
  const now = Date.now();
  const hit = settingsCache.get(key);
  if (hit && hit.expires > now) {
    return (hit.value === undefined ? fallback : hit.value) as T;
  }
  const [row] = await db.select().from(settings).where(eq(settings.key, key));
  const val = row ? (row.value as T) : undefined;
  settingsCache.set(key, { value: val, expires: now + TTL_MS });
  return val === undefined ? fallback : val;
});

export async function setSetting(key: string, value: unknown) {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  settingsCache.set(key, { value, expires: Date.now() + TTL_MS });
}

export const getSite = cache(async () => {
  return { ...SITE_DEFAULTS, ...(await getSetting<Partial<typeof SITE_DEFAULTS>>("site", {})) };
});

export const getHomeSections = cache(async () => {
  const saved = await getSetting<HomeSection[]>("home_sections", []);
  const known = new Map(DEFAULT_HOME_SECTIONS.map((s) => [s.key, s]));
  const out: HomeSection[] = [];
  for (const s of saved) {
    if (known.has(s.key)) {
      out.push({ ...s });
      known.delete(s.key);
    }
  }
  return [...out, ...known.values()];
});

export const getDisabledFeatures = cache(async () => {
  const now = Date.now();
  if (disabledFeaturesCache && disabledFeaturesCache.expires > now) {
    return new Set(disabledFeaturesCache.keys);
  }
  const rows = await db.select().from(features);
  const keys = rows.filter((r) => !r.enabled).map((r) => r.key);
  disabledFeaturesCache = { keys, expires: now + TTL_MS };
  return new Set(keys);
});
