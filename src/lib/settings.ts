import "server-only";
import { cache } from "react";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { settings, subjects } from "@/db/schema";
import { ensureTipsSchema } from "@/lib/tips-schema";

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

const TTL_MS = 60_000;

type SiteState = {
  settingsMap: Map<string, unknown>;
  disabledFeatures: string[];
  expires: number;
};

let siteStateCache: SiteState | null = null;
let siteStatePromise: Promise<SiteState> | null = null;

type SubjectRow = typeof subjects.$inferSelect;
let subjectsCache: { rows: SubjectRow[]; expires: number } | null = null;
let subjectsPromise: Promise<SubjectRow[]> | null = null;

async function loadSiteState(): Promise<SiteState> {
  const now = Date.now();
  if (siteStateCache && siteStateCache.expires > now) {
    return siteStateCache;
  }
  if (siteStatePromise) return siteStatePromise;

  siteStatePromise = (async () => {
    const res = await db.execute<{
      settings: { key: string; value: unknown }[] | null;
      disabled_features: string[] | null;
    }>(sql`
      SELECT
        (SELECT coalesce(json_agg(json_build_object('key', key, 'value', value)), '[]'::json) FROM settings) AS settings,
        (SELECT coalesce(json_agg(key), '[]'::json) FROM features WHERE enabled = false) AS disabled_features
    `);
    const row = res.rows[0];
    const map = new Map<string, unknown>();
    for (const s of row?.settings ?? []) {
      map.set(s.key, s.value);
    }
    const state: SiteState = {
      settingsMap: map,
      disabledFeatures: Array.isArray(row?.disabled_features) ? row.disabled_features : [],
      expires: Date.now() + TTL_MS,
    };
    siteStateCache = state;
    return state;
  })().finally(() => {
    siteStatePromise = null;
  });

  return siteStatePromise;
}

let homeEpoch = 0;

export function getHomeCacheEpoch() {
  return homeEpoch;
}

export function invalidatePublicHomeCache() {
  homeEpoch++;
}

export function invalidateFeaturesCache() {
  if (siteStateCache) {
    siteStateCache.expires = 0;
  }
  homeEpoch++;
}

export function hasSchemaMarker(marker: string): boolean {
  if (!siteStateCache || siteStateCache.expires <= Date.now()) return false;
  return siteStateCache.settingsMap.get(marker) === true;
}

export function markSchemaInCache(marker: string) {
  if (siteStateCache) {
    siteStateCache.settingsMap.set(marker, true);
  }
}

export const getSetting = cache(async <T>(key: string, fallback: T): Promise<T> => {
  const state = await loadSiteState();
  if (!state.settingsMap.has(key)) return fallback;
  const val = state.settingsMap.get(key) as T | undefined;
  return val === undefined ? fallback : val;
});

export async function setSetting(key: string, value: unknown) {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  if (siteStateCache) {
    siteStateCache.settingsMap.set(key, value);
    siteStateCache.expires = Date.now() + TTL_MS;
  }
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
  const state = await loadSiteState();
  return new Set(state.disabledFeatures);
});

export const getActiveSubjects = cache(async (): Promise<SubjectRow[]> => {
  const now = Date.now();
  if (subjectsCache && subjectsCache.expires > now) {
    return subjectsCache.rows;
  }
  if (subjectsPromise) return subjectsPromise;

  subjectsPromise = ensureTipsSchema()
    .then(() =>
      db
        .select()
        .from(subjects)
        .where(eq(subjects.active, true))
        .orderBy(asc(subjects.sortOrder)),
    )
    .then((rows) => {
      subjectsCache = { rows, expires: Date.now() + TTL_MS };
      return rows;
    })
    .finally(() => {
      subjectsPromise = null;
    });

  return subjectsPromise;
});

export function invalidateSubjectsCache() {
  subjectsCache = null;
}

export type ServicesConfig = {
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
  openaiVisionModel?: string;
  openaiSttModel?: string;
  aiEnabled?: boolean;
  ocrEnabled?: boolean;
  sttEnabled?: boolean;
  baleBotToken?: string;
  baleChatId?: string;
  baleDirectRoles?: string[];
};

export const getServicesConfig = cache(async (): Promise<ServicesConfig> => {
  const saved = await getSetting<ServicesConfig>("services_config", {});
  return {
    openaiApiKey: saved.openaiApiKey || process.env.OPENAI_API_KEY || "",
    openaiBaseUrl: (saved.openaiBaseUrl || process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
    openaiModel: saved.openaiModel || process.env.OPENAI_MODEL || "gpt-4o-mini",
    openaiVisionModel: saved.openaiVisionModel || saved.openaiModel || process.env.OPENAI_MODEL || "gpt-4o-mini",
    openaiSttModel: saved.openaiSttModel || process.env.OPENAI_STT_MODEL || "whisper-1",
    aiEnabled: saved.aiEnabled ?? true,
    ocrEnabled: saved.ocrEnabled ?? true,
    sttEnabled: saved.sttEnabled ?? true,
    baleBotToken: saved.baleBotToken || process.env.BALE_BOT_TOKEN || "",
    baleChatId: saved.baleChatId || process.env.BALE_CHAT_ID || "",
    baleDirectRoles: saved.baleDirectRoles ?? ["owner"],
  };
});

export async function saveServicesConfig(patch: Partial<ServicesConfig>) {
  const cur = await getSetting<ServicesConfig>("services_config", {});
  const next: ServicesConfig = { ...cur, ...patch };
  await setSetting("services_config", next);
  return next;
}
