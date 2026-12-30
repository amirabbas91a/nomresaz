import { and, eq } from "drizzle-orm";
import { extractText } from "unpdf";
import { db } from "@/db";
import { files, subjects, tipChapters, tips } from "@/db/schema";
import { handler, HttpError, needPerm, rateLimit } from "@/lib/api";
import { aiText, isAiConfiguredAsync } from "@/lib/ai";
import { logAudit } from "@/lib/audit";
import { ensureTipsSchema, parseFaNumber } from "@/lib/tips-schema";

export const maxDuration = 60;

const MAX_PDF = 15 * 1024 * 1024;
const MAX_PAGES_PER_IMPORT = 60;

type DraftTip = {
  chapterNumber: number | null;
  chapterTitle: string | null;
  title: string;
  body: string;
  icon: string | null;
  page: number | null;
};

function cleanPageText(text: string) {
  return text
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function looksGarbled(text: string) {
  if (!text) return true;
  const bad = (text.match(/[\uFFFD\uE000-\uF8FF]/g) ?? []).length;
  return bad / text.length > 0.2;
}

const CHAPTER_HEADING = /(?:^|\n)\s*(درس|فصل)\s+([۰-۹٠-٩\d]+)\s*[:：.\-]?\s*([^\n]{0,80})/;

/** Fallback without AI: one draft per page, grouped under detected book lessons. */
function pageDrafts(pages: { page: number; text: string }[]): DraftTip[] {
  const drafts: DraftTip[] = [];
  let chapterNumber: number | null = null;
  let chapterTitle: string | null = null;
  for (const { page, text } of pages) {
    const heading = text.match(CHAPTER_HEADING);
    if (heading) {
      chapterNumber = parseFaNumber(heading[2]);
      const rest = heading[3]?.trim();
      chapterTitle = rest ? `${heading[1]} ${heading[2]}: ${rest}` : `${heading[1]} ${heading[2]}`;
    }
    if (text.length < 30) continue;
    const firstLine = text.split("\n").map((l) => l.trim()).find((l) => l.length >= 4);
    drafts.push({
      chapterNumber,
      chapterTitle,
      title: (firstLine ?? `متن صفحه ${page} کتاب`).slice(0, 120),
      body: text.slice(0, 20000),
      icon: "📖",
      page,
    });
  }
  return drafts;
}

/** Ask the configured AI to split the extracted textbook text into study tips.
 *  Strictly grounded in the given text — nothing may be invented. */
async function aiDrafts(
  pages: { page: number; text: string }[],
  subjectName: string,
): Promise<{ drafts: DraftTip[]; skippedChunks: number }> {
  const chunks: string[] = [];
  let current = "";
  for (const { page, text } of pages) {
    const block = `\n[صفحه ${page}]\n${text}\n`;
    if (current.length + block.length > 9000 && current) {
      chunks.push(current);
      current = "";
    }
    current += block;
  }
  if (current) chunks.push(current);

  const system = [
    `تو ویراستار محتوای آموزشی درس «${subjectName}» هستی. متن زیر عیناً از PDF کتاب درسی رسمی استخراج شده است.`,
    "از همین متن، نکته‌های درسی کوتاه و دقیق استخراج کن. قوانین سخت‌گیرانه:",
    "- فقط و فقط از اطلاعات موجود در متن استفاده کن؛ هیچ مطلب، مثال، عدد یا توضیحی از خودت اضافه نکن.",
    "- متن هر نکته باید برگرفته از عین عبارت‌های کتاب باشد (می‌توانی جمله‌ها را کوتاه و مرتب کنی، اما معنا و اعداد دقیقاً حفظ شود).",
    "- اگر بخشی از متن ناخوانا یا ناقص بود، آن را کنار بگذار و حدس نزن.",
    "- برای هر نکته شماره و عنوان درس کتاب را اگر در متن مشخص است بنویس؛ اگر مشخص نیست null بگذار.",
    "- عنوان نکته کوتاه و دقیقاً مرتبط با محتوای همان نکته باشد.",
    "خروجی فقط یک آرایه JSON باشد، بدون هیچ متن اضافه:",
    '[{"chapterNumber":1,"chapterTitle":"درس ۱: ...","title":"...","body":"...","icon":"💡","page":3}]',
    "اگر در این بخش نکته قابل استخراجی نیست، [] برگردان.",
  ].join("\n");

  const drafts: DraftTip[] = [];
  for (const chunk of chunks.slice(0, 8)) {
    const raw = await aiText(system, chunk, 0.1);
    const jsonText = raw.replace(/```json|```/g, "").trim();
    const start = jsonText.indexOf("[");
    const end = jsonText.lastIndexOf("]");
    if (start < 0 || end <= start) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText.slice(start, end + 1));
    } catch {
      continue;
    }
    if (!Array.isArray(parsed)) continue;
    for (const item of parsed as Record<string, unknown>[]) {
      const title = typeof item.title === "string" ? item.title.trim() : "";
      const body = typeof item.body === "string" ? item.body.trim() : "";
      if (!title || !body) continue;
      drafts.push({
        chapterNumber: typeof item.chapterNumber === "number" ? item.chapterNumber : parseFaNumber(String(item.chapterNumber ?? "")),
        chapterTitle: typeof item.chapterTitle === "string" && item.chapterTitle.trim() ? item.chapterTitle.trim().slice(0, 300) : null,
        title: title.slice(0, 300),
        body: body.slice(0, 20000),
        icon: typeof item.icon === "string" && item.icon.trim() ? item.icon.trim().slice(0, 16) : "💡",
        page: typeof item.page === "number" ? item.page : null,
      });
    }
  }
  return { drafts, skippedChunks: Math.max(0, chunks.length - 8) };
}

async function findOrCreateChapter(
  subjectId: number,
  draft: DraftTip,
  cache: Map<string, number>,
  stats: { created: number },
) {
  if (draft.chapterNumber == null && !draft.chapterTitle) return null;
  const number = draft.chapterNumber ?? parseFaNumber(draft.chapterTitle ?? "") ?? 1;
  const key = `${subjectId}:${number}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const [existing] = await db
    .select({ id: tipChapters.id })
    .from(tipChapters)
    .where(and(eq(tipChapters.subjectId, subjectId), eq(tipChapters.number, number)));
  if (existing) {
    cache.set(key, existing.id);
    return existing.id;
  }
  const [row] = await db
    .insert(tipChapters)
    .values({
      subjectId,
      number,
      title: draft.chapterTitle ?? `درس ${number}`,
      sortOrder: number,
    })
    .returning({ id: tipChapters.id });
  cache.set(key, row.id);
  stats.created += 1;
  return row.id;
}

// Import a textbook PDF: extract its real text, create DRAFT tips grouped by
// book lesson. Nothing is shown to students until the admin reviews & publishes.
export const POST = handler(async (req) => {
  const user = await needPerm("subjects");
  await ensureTipsSchema();
  rateLimit(`tips-import:${user.id}`, 10, 10 * 60_000);

  const form = await req.formData();
  const file = form.get("file");
  const subjectId = Number(form.get("subjectId"));
  const fromPage = Math.max(1, Number(form.get("fromPage")) || 1);
  const toPageRaw = Number(form.get("toPage")) || 0;
  const useAi = form.get("useAi") !== "0";
  if (!(file instanceof File)) throw new HttpError(400, "فایل PDF انتخاب نشده است.");
  if (!Number.isInteger(subjectId) || subjectId <= 0) throw new HttpError(400, "درس را انتخاب کنید.");
  if (file.size === 0) throw new HttpError(400, "فایل خالی است.");
  if (file.size > MAX_PDF) throw new HttpError(413, "حجم PDF بیش از ۱۵ مگابایت است؛ کتاب را در چند بخش وارد کنید.");

  const [subject] = await db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.id, subjectId));
  if (!subject) throw new HttpError(404, "درس یافت نشد.");

  const data = Buffer.from(await file.arrayBuffer());
  if (data.subarray(0, 4).toString() !== "%PDF") throw new HttpError(415, "فایل انتخاب‌شده PDF نیست.");

  let totalPages = 0;
  let pageTexts: string[] = [];
  try {
    const extracted = await extractText(new Uint8Array(data), { mergePages: false });
    totalPages = extracted.totalPages;
    pageTexts = extracted.text;
  } catch {
    throw new HttpError(422, "خواندن این PDF ممکن نشد؛ فایل ممکن است خراب یا رمزدار باشد.");
  }

  const toPage = Math.min(totalPages, toPageRaw > 0 ? toPageRaw : totalPages);
  if (toPage < fromPage) throw new HttpError(400, "بازه صفحه‌ها نامعتبر است.");
  if (toPage - fromPage + 1 > MAX_PAGES_PER_IMPORT) {
    throw new HttpError(400, `در هر بار حداکثر ${MAX_PAGES_PER_IMPORT} صفحه وارد کنید (بازه صفحه را محدود کنید).`);
  }
  const pages = pageTexts
    .slice(fromPage - 1, toPage)
    .map((text, i) => ({ page: fromPage + i, text: cleanPageText(text) }))
    .filter((p) => p.text.length > 0);

  const allText = pages.map((p) => p.text).join("\n");
  if (allText.length < 80 || looksGarbled(allText)) {
    throw new HttpError(
      422,
      "از این PDF متن قابل خواندنی استخراج نشد (احتمالاً اسکن تصویری است یا فونت آن متن واقعی ندارد). برای اینکه محتوای ساختگی منتشر نشود، چیزی ثبت نشد؛ PDF دارای متن کتاب رسمی را بارگذاری کنید.",
    );
  }

  // Keep the source PDF so the admin can re-check drafts against the book.
  const [fileRow] = await db
    .insert(files)
    .values({ name: file.name.slice(0, 200), mime: "application/pdf", size: file.size, data, ownerId: user.id, isPublic: false })
    .returning({ id: files.id });

  let drafts: DraftTip[] = [];
  let method: "ai" | "pages" = "pages";
  let note = "";
  if (useAi && (await isAiConfiguredAsync())) {
    try {
      const ai = await aiDrafts(pages, subject.name);
      drafts = ai.drafts;
      if (drafts.length > 0) {
        method = "ai";
        if (ai.skippedChunks > 0) {
          note = "متن این بازه طولانی بود و بخش پایانی آن با هوش مصنوعی پردازش نشد؛ برای آن بخش، بازه صفحه کوچک‌تری را جداگانه وارد کنید.";
        }
      } else note = "هوش مصنوعی نکته‌ای پیدا نکرد؛ پیش‌نویس صفحه‌به‌صفحه ساخته شد.";
    } catch {
      note = "پردازش هوش مصنوعی ناموفق بود؛ پیش‌نویس صفحه‌به‌صفحه از متن کتاب ساخته شد.";
    }
  } else if (useAi) {
    note = "سرویس هوش مصنوعی پیکربندی نشده است؛ پیش‌نویس صفحه‌به‌صفحه از متن کتاب ساخته شد.";
  }
  if (drafts.length === 0) drafts = pageDrafts(pages);
  if (drafts.length === 0) throw new HttpError(422, "در این بازه صفحه، محتوای قابل ثبت پیدا نشد.");

  const chapterCache = new Map<string, number>();
  const chapterStats = { created: 0 };
  let created = 0;
  for (const [i, draft] of drafts.entries()) {
    const chapterId = await findOrCreateChapter(subjectId, draft, chapterCache, chapterStats);
    await db.insert(tips).values({
      title: draft.title,
      body: draft.body,
      subjectId,
      chapterId,
      chapter: draft.chapterTitle,
      icon: draft.icon,
      sortOrder: i,
      status: "draft",
      sourceFileId: fileRow.id,
      sourcePage: draft.page,
    });
    created += 1;
  }

  await logAudit({ user, action: "tips.import", entity: "tips", entityId: fileRow.id });
  return {
    ok: true,
    method,
    note,
    totalPages,
    fromPage,
    toPage,
    drafts: created,
    chapters: chapterStats.created,
  };
});
