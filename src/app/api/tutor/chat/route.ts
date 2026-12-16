import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { lessons, subjects, tips, tutorConversations, tutorMessages } from "@/db/schema";
import { chatCompletion, isAiConfiguredAsync } from "@/lib/ai";
import { handler, HttpError, needFeature, needUser, rateLimit, readJson } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const maxDuration = 60;

const schema = z.object({
  conversationId: z.string().uuid().optional(),
  subjectId: z.number().int().positive().nullable().optional(),
  message: z.string().trim().min(1, "پیام خالی است.").max(3000),
});

export const POST = handler(async (req) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  await needFeature("ai");
  rateLimit(`tutor:${user.id}`, 25, 10 * 60_000);
  if (!(await isAiConfiguredAsync())) {
    throw new HttpError(503, "سرویس هوش مصنوعی در حال حاضر روی سرور پیکربندی نشده است.");
  }

  const b = schema.parse(await readJson(req));
  let convId = b.conversationId;
  let subjectId = b.subjectId ?? null;

  if (convId) {
    const [c] = await db.select().from(tutorConversations).where(and(eq(tutorConversations.id, convId), eq(tutorConversations.userId, user.id)));
    if (!c) throw new HttpError(404, "گفت‌وگو یافت نشد.");
    if (subjectId === null) subjectId = c.subjectId;
  } else {
    const [c] = await db
      .insert(tutorConversations)
      .values({ userId: user.id, subjectId, title: b.message.slice(0, 60) })
      .returning({ id: tutorConversations.id });
    convId = c.id;
  }

  // Ground answers lightly in verified platform lessons & tips for the selected subject (read-only)
  let contextBlock = "";
  let subjectName = "";
  if (subjectId) {
    const [[sub], subLessons, subTips] = await Promise.all([
      db.select({ name: subjects.name }).from(subjects).where(eq(subjects.id, subjectId)),
      db.select({ title: lessons.title, summary: lessons.summary }).from(lessons).where(and(eq(lessons.subjectId, subjectId), eq(lessons.status, "published"))).orderBy(desc(lessons.publishedAt)).limit(4),
      db.select({ title: tips.title, body: tips.body }).from(tips).where(and(eq(tips.subjectId, subjectId), eq(tips.status, "published"))).orderBy(desc(tips.createdAt)).limit(4),
    ]);
    subjectName = sub?.name ?? "";
    const parts: string[] = [];
    if (subLessons.length) {
      parts.push("درس‌نامه‌های مرتبط در نمره‌ساز:\n" + subLessons.map((l) => `- ${l.title}${l.summary ? `: ${l.summary}` : ""}`).join("\n"));
    }
    if (subTips.length) {
      parts.push("نکته‌های درسی تأییدشده:\n" + subTips.map((t) => `- ${t.title}: ${t.body.slice(0, 220)}`).join("\n"));
    }
    if (parts.length) contextBlock = "\n\n" + parts.join("\n\n");
  }

  const systemPrompt = `تو «معلم هوشمند نمره‌ساز» هستی؛ یک دستیار آموزشی دقیق، صبور و تشویق‌کننده برای دانش‌آموزان پایه نهم ایران.${subjectName ? ` درس انتخاب‌شده: ${subjectName}.` : ""}
قواعد مهم:
- فقط به فارسی روشن، روان و مرحله‌به‌مرحله آموزش بده.
- اگر دانش‌آموز پرسش درسی پرسید، روش حل و مفهوم را گام‌به‌گام توضیح بده و مثال ساده بزن؛ می‌توانی در پایان یک سؤال تمرینی کوتاه پیشنهاد کنی.
- اگر درباره چیزی مطمئن نیستی یا اطلاعات کافی نداری، صادقانه بگو و هرگز مطلب علمی اشتباه یا حدسی را به‌عنوان واقعیت قطعی بیان نکن.
- از ساختن نمره، ادعای دسترسی به دیتابیس یا تغییر اطلاعات حساب خودداری کن؛ تو صرفاً معلم کمکی هستی.
- برای فرمول‌ها از \`$...$\` و برای کد از بلوک \`\`\` استفاده کن.${contextBlock}`;

  await db.insert(tutorMessages).values({ conversationId: convId, role: "user", content: b.message });

  const history = await db
    .select({ role: tutorMessages.role, content: tutorMessages.content })
    .from(tutorMessages)
    .where(eq(tutorMessages.conversationId, convId))
    .orderBy(asc(tutorMessages.createdAt));

  const completion = await chatCompletion({
    temperature: 0.35,
    messages: [{ role: "system", content: systemPrompt }, ...history.slice(-14)],
  });
  const reply = completion.choices[0]?.message.content?.trim() || "پاسخی دریافت نشد. لطفاً سؤال را کمی واضح‌تر بنویس و دوباره تلاش کن.";

  const [saved] = await db
    .insert(tutorMessages)
    .values({ conversationId: convId, role: "assistant", content: reply })
    .returning({ id: tutorMessages.id, role: tutorMessages.role, content: tutorMessages.content, createdAt: tutorMessages.createdAt });

  await db.update(tutorConversations).set({ updatedAt: new Date(), subjectId }).where(eq(tutorConversations.id, convId));
  return { conversationId: convId, message: saved };
});
