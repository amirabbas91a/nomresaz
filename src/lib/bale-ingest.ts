import "server-only";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  announcements,
  assignments,
  contests,
  files,
  footballItems,
  lessons,
  pages,
  resources,
  tips,
  type PageBlock,
} from "@/db/schema";
import { downloadBaleFile, getBaleUpdates } from "./bale";
import {
  getActiveSubjects,
  getServicesConfig,
  getSetting,
  invalidatePublicHomeCache,
  setSetting,
} from "./settings";

export type BaleTarget =
  | "library"
  | "football"
  | "assignments"
  | "announcements"
  | "lessons"
  | "tips"
  | "contests"
  | "page";

export type BaleHashtagRule = {
  id: string;
  hashtag: string;
  aliases?: string[];
  target: BaleTarget;
  pageSlug?: string;
  defaultSubjectId?: number | null;
  label?: string;
  enabled: boolean;
  builtin?: boolean;
};

export type BaleSyncSettings = {
  enabled: boolean;
  webhookSecret: string;
  allowedChatIds: string[];
  defaultTarget: BaleTarget | "";
  autoPublish: boolean;
  lastUpdateOffset: number;
};

export type BaleSyncLog = {
  id: string;
  at: string;
  messageId: number;
  chatId: string;
  hashtags: string[];
  subjectName?: string;
  target: string;
  targetId?: string | number;
  title: string;
  ok: boolean;
  note?: string;
  url?: string;
};

export const BALE_TARGET_LABELS: Record<BaleTarget, string> = {
  library: "کتابخانه",
  football: "لذت فوتبال",
  assignments: "تکالیف",
  announcements: "اطلاعیه‌ها",
  lessons: "درس‌خانه",
  tips: "نکته‌های درسی",
  contests: "مسابقات",
  page: "صفحه اختصاصی",
};

export const DEFAULT_BALE_HASHTAG_RULES: BaleHashtagRule[] = [
  {
    id: "builtin-library",
    hashtag: "کتابخانه",
    aliases: ["منابع", "جزوه", "کتاب"],
    target: "library",
    label: "کتابخانه",
    enabled: true,
    builtin: true,
  },
  {
    id: "builtin-football",
    hashtag: "لذت فوتبال",
    aliases: ["لذت_فوتبال", "فوتبال"],
    target: "football",
    label: "لذت فوتبال",
    enabled: true,
    builtin: true,
  },
  {
    id: "builtin-assignments",
    hashtag: "تکالیف",
    aliases: ["تکلیف", "تمرین"],
    target: "assignments",
    label: "تکالیف",
    enabled: true,
    builtin: true,
  },
  {
    id: "builtin-announcements",
    hashtag: "اطلاعیه",
    aliases: ["اطلاعیه‌ها", "اطلاعیه ها", "اطلاع‌رسانی", "خبر"],
    target: "announcements",
    label: "اطلاعیه‌ها",
    enabled: true,
    builtin: true,
  },
  {
    id: "builtin-lessons",
    hashtag: "درس خانه",
    aliases: ["درس‌خانه", "درسخانه", "درس_خانه"],
    target: "lessons",
    label: "درس‌خانه",
    enabled: true,
    builtin: true,
  },
  {
    id: "builtin-tips",
    hashtag: "نکته",
    aliases: ["نکته‌های درسی", "نکته درسی", "نکات"],
    target: "tips",
    label: "نکته‌های درسی",
    enabled: true,
    builtin: true,
  },
  {
    id: "builtin-contests",
    hashtag: "مسابقه",
    aliases: ["مسابقات", "چالش"],
    target: "contests",
    label: "مسابقات",
    enabled: true,
    builtin: true,
  },
];

export function normalizePersianTag(raw: string): string {
  return raw
    .replace(/^#+/, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .replace(/[\u200c\u200f\u200e_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function compactTag(raw: string): string {
  return normalizePersianTag(raw).replace(/\s+/g, "");
}

export async function getBaleHashtagRules(): Promise<BaleHashtagRule[]> {
  const saved = await getSetting<BaleHashtagRule[] | null>("bale_hashtag_routes", null);
  if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_BALE_HASHTAG_RULES;
  const byId = new Map(saved.map((r) => [r.id, r]));
  const merged: BaleHashtagRule[] = [];
  for (const def of DEFAULT_BALE_HASHTAG_RULES) {
    merged.push(byId.get(def.id) ?? def);
    byId.delete(def.id);
  }
  for (const extra of byId.values()) {
    merged.push(extra);
  }
  return merged;
}

export async function saveBaleHashtagRules(rules: BaleHashtagRule[]) {
  await setSetting("bale_hashtag_routes", rules);
}

export async function getBaleSyncSettings(): Promise<BaleSyncSettings> {
  const saved = await getSetting<Partial<BaleSyncSettings>>("bale_sync_settings", {});
  let secret = saved.webhookSecret;
  if (!secret) {
    secret = randomBytes(16).toString("hex");
    await setSetting("bale_sync_settings", {
      enabled: saved.enabled ?? true,
      webhookSecret: secret,
      allowedChatIds: saved.allowedChatIds ?? [],
      defaultTarget: saved.defaultTarget ?? "tips",
      autoPublish: saved.autoPublish ?? true,
      lastUpdateOffset: saved.lastUpdateOffset ?? 0,
    });
  }
  return {
    enabled: saved.enabled ?? true,
    webhookSecret: secret,
    allowedChatIds: Array.isArray(saved.allowedChatIds) ? saved.allowedChatIds : [],
    defaultTarget: saved.defaultTarget ?? "tips",
    autoPublish: saved.autoPublish ?? true,
    lastUpdateOffset: saved.lastUpdateOffset ?? 0,
  };
}

export async function saveBaleSyncSettings(patch: Partial<BaleSyncSettings>) {
  const cur = await getBaleSyncSettings();
  const next: BaleSyncSettings = { ...cur, ...patch };
  await setSetting("bale_sync_settings", next);
  return next;
}

export async function getBaleSyncLogs(): Promise<BaleSyncLog[]> {
  const logs = await getSetting<BaleSyncLog[]>("bale_sync_logs", []);
  return Array.isArray(logs) ? logs : [];
}

async function appendBaleSyncLog(entry: BaleSyncLog) {
  const cur = await getBaleSyncLogs();
  const next = [entry, ...cur].slice(0, 50);
  await setSetting("bale_sync_logs", next);
}

async function isProcessedMessage(key: string): Promise<boolean> {
  const ids = await getSetting<string[]>("bale_processed_ids", []);
  return Array.isArray(ids) && ids.includes(key);
}

async function markProcessedMessage(key: string) {
  const ids = await getSetting<string[]>("bale_processed_ids", []);
  const next = [key, ...(Array.isArray(ids) ? ids.filter((x) => x !== key) : [])].slice(0, 300);
  await setSetting("bale_processed_ids", next);
}

type BalePhoto = { file_id: string; width?: number; height?: number; file_size?: number };
type BaleMedia = { file_id: string; file_name?: string; mime_type?: string; file_size?: number };

export type BaleMessage = {
  message_id: number;
  chat: { id: number | string; title?: string; username?: string; type?: string };
  from?: { id: number | string; username?: string; first_name?: string; is_bot?: boolean };
  date?: number;
  text?: string;
  caption?: string;
  photo?: BalePhoto[];
  document?: BaleMedia;
  video?: BaleMedia;
  audio?: BaleMedia;
  voice?: BaleMedia;
};

export type BaleUpdate = {
  update_id?: number;
  message?: BaleMessage;
  channel_post?: BaleMessage;
  edited_message?: BaleMessage;
  edited_channel_post?: BaleMessage;
};

function extractHashtagCandidates(
  rawText: string,
  rules: BaleHashtagRule[],
  subjectNames: string[],
): { matchedRules: BaleHashtagRule[]; matchedSubjectName?: string; rawTags: string[]; cleanText: string } {
  const textNorm = rawText
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه");

  const rawTokens = new Set<string>();
  const singleRegex = /#([^\s#.,،؛!؟:()\[\]{}«»"']+)/g;
  for (const m of textNorm.matchAll(singleRegex)) {
    if (m[1]) rawTokens.add(m[1]);
  }

  // Also detect multi-word hashtags like "#لذت فوتبال" or "#کمک های اولیه"
  const multiPhrases: string[] = [];
  for (const r of rules) {
    if (!r.enabled) continue;
    multiPhrases.push(r.hashtag, ...(r.aliases ?? []));
  }
  for (const s of subjectNames) {
    multiPhrases.push(s);
  }

  const matchedMultiPhrases: string[] = [];
  const lowerNorm = textNorm.replace(/[\u200c_]+/g, " ").toLowerCase();
  for (const phrase of multiPhrases) {
    const pNorm = normalizePersianTag(phrase);
    if (!pNorm || !pNorm.includes(" ")) continue;
    const escaped = pNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "[\\s_\\u200c]+");
    const re = new RegExp(`#${escaped}(?=$|[\\s#.,،؛!؟:()\\[\\]{}«»"'])`, "i");
    if (re.test(lowerNorm)) {
      matchedMultiPhrases.push(pNorm);
      rawTokens.add(pNorm);
    }
  }

  const normalizedTokens = Array.from(rawTokens).map((t) => ({
    raw: t,
    norm: normalizePersianTag(t),
    compact: compactTag(t),
  }));

  const matchedRules: BaleHashtagRule[] = [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const candidates = [rule.hashtag, ...(rule.aliases ?? [])];
    const hit = candidates.some((c) => {
      const cNorm = normalizePersianTag(c);
      const cCompact = compactTag(c);
      return normalizedTokens.some((t) => t.norm === cNorm || t.compact === cCompact);
    });
    if (hit) matchedRules.push(rule);
  }

  // Match subject hashtags (#های درس)
  let matchedSubjectName: string | undefined;
  for (const sName of subjectNames) {
    const sNorm = normalizePersianTag(sName);
    const sCompact = compactTag(sName);
    const hit = normalizedTokens.some((t) => {
      if (!t.compact) return false;
      if (t.norm === sNorm || t.compact === sCompact) return true;
      // Allow short alias e.g. #معارف -> معارف اسلامی, #املا -> املا و نگارش (when tag >= 3 chars)
      if (t.compact.length >= 3 && sCompact.startsWith(t.compact)) return true;
      return false;
    });
    if (hit) {
      matchedSubjectName = sName;
      break;
    }
  }

  // Strip matched routing/subject hashtags cleanly from the text
  let clean = rawText;
  for (const phrase of matchedMultiPhrases) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "[\\s_\\u200c]+");
    clean = clean.replace(new RegExp(`#${escaped}`, "gi"), " ");
  }
  const matchedSet = new Set<string>();
  for (const r of matchedRules) {
    matchedSet.add(compactTag(r.hashtag));
    for (const a of r.aliases ?? []) matchedSet.add(compactTag(a));
  }
  if (matchedSubjectName) matchedSet.add(compactTag(matchedSubjectName));

  clean = clean.replace(/#([^\s#.,،؛!؟:()\[\]{}«»"']+)/g, (full, tok: string) => {
    const c = compactTag(tok);
    if (matchedSet.has(c)) return "";
    if (matchedSubjectName && c.length >= 3 && compactTag(matchedSubjectName).startsWith(c)) return "";
    return full;
  });

  clean = clean
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
    .filter((line, idx, arr) => !(line === "" && (idx === 0 || idx === arr.length - 1 || arr[idx - 1] === "")))
    .join("\n")
    .trim();

  return {
    matchedRules,
    matchedSubjectName,
    rawTags: normalizedTokens.map((t) => t.norm).filter(Boolean),
    cleanText: clean,
  };
}

function splitTitleAndBody(cleanText: string, fallbackTitle: string): { title: string; body: string } {
  if (!cleanText) return { title: fallbackTitle, body: fallbackTitle };
  const lines = cleanText.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { title: fallbackTitle, body: fallbackTitle };
  const first = lines[0];
  if (lines.length === 1) {
    if (first.length <= 90) return { title: first, body: first };
    return { title: `${first.slice(0, 80)}...`, body: first };
  }
  const title = first.length <= 100 ? first : `${first.slice(0, 90)}...`;
  const body = lines.slice(1).join("\n").trim() || first;
  return { title, body };
}

export async function processBaleUpdate(
  update: BaleUpdate,
  options?: { skipDedupe?: boolean; skipAuthCheck?: boolean },
): Promise<{
  handled: boolean;
  reason?: string;
  results?: { target: string; id: string | number; url: string; title: string }[];
}> {
  const msg = update.channel_post ?? update.message ?? update.edited_channel_post ?? update.edited_message;
  if (!msg || !msg.chat) return { handled: false, reason: "پیام معتبری در بروزرسانی نبود." };

  const syncCfg = await getBaleSyncSettings();
  if (!syncCfg.enabled && !options?.skipAuthCheck) {
    return { handled: false, reason: "همگام‌سازی خودکار بله غیرفعال است." };
  }

  const svc = await getServicesConfig();
  const chatIdStr = String(msg.chat.id);
  const allowed = new Set(
    [svc.baleChatId, ...syncCfg.allowedChatIds].map((x) => String(x || "").trim()).filter(Boolean),
  );
  if (!options?.skipAuthCheck && allowed.size > 0 && !allowed.has(chatIdStr)) {
    return { handled: false, reason: `چت ${chatIdStr} در فهرست چت‌های مجاز نیست.` };
  }

  const dedupeKey = `${chatIdStr}:${msg.message_id}`;
  if (!options?.skipDedupe && (await isProcessedMessage(dedupeKey))) {
    return { handled: false, reason: "این پیام قبلاً پردازش شده است." };
  }

  const rawText = (msg.text || msg.caption || "").trim();
  const rules = await getBaleHashtagRules();
  const activeSubjects = await getActiveSubjects();
  const subjectByName = new Map(activeSubjects.map((s) => [s.name, s]));

  const { matchedRules, matchedSubjectName, rawTags, cleanText } = extractHashtagCandidates(
    rawText,
    rules,
    activeSubjects.map((s) => s.name),
  );

  // If no explicit routing hashtag matched, but a subject hashtag matched (e.g. #فارسی) and defaultTarget is set:
  const effectiveRules: BaleHashtagRule[] = [...matchedRules];
  if (effectiveRules.length === 0 && matchedSubjectName && syncCfg.defaultTarget) {
    effectiveRules.push({
      id: "default-subject-target",
      hashtag: matchedSubjectName,
      target: syncCfg.defaultTarget,
      enabled: true,
    });
  }

  if (effectiveRules.length === 0) {
    return { handled: false, reason: "هشتگ مقصد یا هشتگ درس معتبری در پیام پیدا نشد." };
  }

  // Download attached media (if any) once and store in `files` table
  let storedFile: { id: string; name: string; mime: string; url: string } | null = null;
  const largestPhoto = msg.photo && msg.photo.length > 0 ? msg.photo[msg.photo.length - 1] : undefined;
  const mediaFileId = msg.document?.file_id || msg.video?.file_id || msg.audio?.file_id || msg.voice?.file_id || largestPhoto?.file_id;
  const mediaName = msg.document?.file_name || msg.video?.file_name || msg.audio?.file_name || (largestPhoto ? `bale-photo-${msg.message_id}.jpg` : "bale-file");
  const mediaMime = msg.document?.mime_type || msg.video?.mime_type || msg.audio?.mime_type || msg.voice?.mime_type || (largestPhoto ? "image/jpeg" : "application/octet-stream");

  if (mediaFileId) {
    const dl = await downloadBaleFile(mediaFileId, mediaName, mediaMime);
    if (dl) {
      const [insertedFile] = await db
        .insert(files)
        .values({
          name: dl.name,
          mime: dl.mime,
          size: dl.size,
          data: dl.buffer,
          telegramFileId: mediaFileId,
          isPublic: true,
        })
        .returning({ id: files.id, name: files.name, mime: files.mime });
      if (insertedFile) {
        storedFile = {
          id: insertedFile.id,
          name: insertedFile.name,
          mime: insertedFile.mime,
          url: `/api/files/${insertedFile.id}`,
        };
      }
    }
  }

  const isImage = !!storedFile?.mime.startsWith("image/");
  const isVideo = !!storedFile?.mime.startsWith("video/");
  const fallbackTitle = storedFile ? storedFile.name : matchedSubjectName ? `مطلب ${matchedSubjectName}` : "مطلب جدید از بله";
  const { title, body } = splitTitleAndBody(cleanText, fallbackTitle);

  const results: { target: string; id: string | number; url: string; title: string }[] = [];

  for (const rule of effectiveRules) {
    const subjectId = matchedSubjectName
      ? (subjectByName.get(matchedSubjectName)?.id ?? rule.defaultSubjectId ?? null)
      : (rule.defaultSubjectId ?? null);

    if (rule.target === "library") {
      const kind = storedFile?.mime === "application/pdf"
        ? "pdf"
        : isVideo
          ? "video"
          : isImage
            ? "image"
            : storedFile
              ? "file"
              : "note";
      const [row] = await db
        .insert(resources)
        .values({
          title,
          description: body,
          subjectId,
          kind,
          fileId: storedFile?.id ?? null,
          coverImageUrl: isImage ? storedFile?.url : null,
          status: syncCfg.autoPublish ? "published" : "draft",
        })
        .returning({ id: resources.id });
      results.push({ target: "library", id: row.id, url: "/library", title });
    } else if (rule.target === "football") {
      const [row] = await db
        .insert(footballItems)
        .values({
          kind: isVideo ? "video" : "news",
          title,
          summary: body.slice(0, 220),
          body,
          imageUrl: isImage ? storedFile?.url : null,
          videoUrl: isVideo ? storedFile?.url : null,
          tags: rawTags,
          status: syncCfg.autoPublish ? "published" : "draft",
          publishedAt: syncCfg.autoPublish ? new Date() : null,
        })
        .returning({ id: footballItems.id });
      results.push({ target: "football", id: row.id, url: "/football", title });
    } else if (rule.target === "assignments") {
      const [row] = await db
        .insert(assignments)
        .values({
          title,
          description: body,
          subjectId,
          assignDate: new Date(),
          fileId: storedFile?.id ?? null,
          status: syncCfg.autoPublish ? "active" : "draft",
        })
        .returning({ id: assignments.id });
      results.push({ target: "assignments", id: row.id, url: "/assignments", title });
    } else if (rule.target === "announcements") {
      const [row] = await db
        .insert(announcements)
        .values({
          title,
          body,
          imageUrl: isImage ? storedFile?.url : null,
          coverImageUrl: isImage ? storedFile?.url : null,
          active: syncCfg.autoPublish,
          status: syncCfg.autoPublish ? "published" : "draft",
          audience: "all",
        })
        .returning({ id: announcements.id });
      results.push({ target: "announcements", id: row.id, url: "/announcements", title });
    } else if (rule.target === "lessons") {
      const [row] = await db
        .insert(lessons)
        .values({
          subjectId,
          title,
          summary: body.slice(0, 220),
          body,
          imageUrl: isImage ? storedFile?.url : null,
          videoUrl: isVideo ? storedFile?.url : null,
          fileId: storedFile?.id ?? null,
          tags: rawTags,
          status: syncCfg.autoPublish ? "published" : "draft",
          publishedAt: syncCfg.autoPublish ? new Date() : null,
        })
        .returning({ id: lessons.id });
      results.push({ target: "lessons", id: row.id, url: `/lessons/${row.id}`, title });
    } else if (rule.target === "tips") {
      const [row] = await db
        .insert(tips)
        .values({
          title,
          body,
          subjectId,
          status: syncCfg.autoPublish ? "published" : "draft",
        })
        .returning({ id: tips.id });
      results.push({ target: "tips", id: row.id, url: "/tips", title });
    } else if (rule.target === "contests") {
      const [row] = await db
        .insert(contests)
        .values({
          title,
          description: body,
          status: syncCfg.autoPublish ? "published" : "draft",
          points: 10,
        })
        .returning({ id: contests.id });
      results.push({ target: "contests", id: row.id, url: "/contests", title });
    } else if (rule.target === "page" && rule.pageSlug) {
      const slug = rule.pageSlug.trim().replace(/^\/+/, "");
      const [existingPage] = await db.select().from(pages).where(eq(pages.slug, slug)).limit(1);
      const newBlocks: PageBlock[] = [
        {
          id: `bale-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: "card",
          title,
          text: body,
        },
      ];
      if (isImage && storedFile) {
        newBlocks.push({
          id: `bale-img-${Date.now()}`,
          type: "image",
          imageUrl: storedFile.url,
          title,
        });
      } else if (isVideo && storedFile) {
        newBlocks.push({
          id: `bale-vid-${Date.now()}`,
          type: "video",
          buttonUrl: storedFile.url,
          title,
        });
      } else if (storedFile) {
        newBlocks.push({
          id: `bale-file-${Date.now()}`,
          type: "file",
          buttonUrl: storedFile.url,
          buttonLabel: storedFile.name,
        });
      }

      if (existingPage) {
        const updatedBlocks = [...newBlocks, ...(existingPage.blocks ?? [])];
        await db
          .update(pages)
          .set({ blocks: updatedBlocks, updatedAt: new Date() })
          .where(eq(pages.id, existingPage.id));
        results.push({ target: `page:${slug}`, id: existingPage.id, url: `/p/${slug}`, title });
      } else {
        const [createdPage] = await db
          .insert(pages)
          .values({
            slug,
            title: rule.label || rule.hashtag,
            blocks: newBlocks,
            status: syncCfg.autoPublish ? "published" : "draft",
          })
          .returning({ id: pages.id });
        results.push({ target: `page:${slug}`, id: createdPage.id, url: `/p/${slug}`, title });
      }
    }
  }

  if (results.length > 0) {
    if (!options?.skipDedupe) await markProcessedMessage(dedupeKey);
    invalidatePublicHomeCache();
    for (const r of results) {
      await appendBaleSyncLog({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        at: new Date().toISOString(),
        messageId: msg.message_id,
        chatId: chatIdStr,
        hashtags: rawTags,
        subjectName: matchedSubjectName,
        target: r.target,
        targetId: r.id,
        title: r.title,
        ok: true,
        url: r.url,
      });
    }
  }

  return { handled: results.length > 0, results };
}

export async function syncRecentBaleUpdates() {
  const syncCfg = await getBaleSyncSettings();
  const res = await getBaleUpdates(syncCfg.lastUpdateOffset || undefined, 50);
  if (!res.ok || !Array.isArray(res.result)) {
    return { ok: false, error: res.description || "خطا در دریافت پیام‌های بله", imported: 0 };
  }

  let maxUpdateId = syncCfg.lastUpdateOffset || 0;
  let imported = 0;
  const details: { title: string; target: string; url: string }[] = [];

  for (const item of res.result as BaleUpdate[]) {
    if (typeof item.update_id === "number" && item.update_id >= maxUpdateId) {
      maxUpdateId = item.update_id + 1;
    }
    const out = await processBaleUpdate(item);
    if (out.handled && out.results) {
      imported += out.results.length;
      for (const r of out.results) details.push({ title: r.title, target: r.target, url: r.url });
    }
  }

  if (maxUpdateId > (syncCfg.lastUpdateOffset || 0)) {
    await saveBaleSyncSettings({ lastUpdateOffset: maxUpdateId });
  }

  return { ok: true, checked: res.result.length, imported, details };
}
