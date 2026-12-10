import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { files, notebooks, subjects } from "@/db/schema";
import { handler, HttpError, needFeature, needUser, readJson } from "@/lib/api";
import { hasPerm } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { sendDocumentToBale, sendToBale } from "@/lib/bale";
import { buildNotebookDocx } from "@/lib/docx";
import { formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getSite, invalidatePublicHomeCache } from "@/lib/settings";

const schema = z.object({
  action: z.enum(["request", "withdraw", "publish_direct", "approve", "reject", "unpublish", "send_bale"]),
  bale: z.boolean().optional(),
  baleAttachDocx: z.boolean().optional(),
  baleChatId: z.string().max(120).optional(),
  baleText: z.string().max(3000).optional(),
  note: z.string().max(300).optional(),
});

async function dispatchToBale(nb: typeof notebooks.$inferSelect, opts: { attachDocx?: boolean; chatId?: string; customText?: string }) {
  const [sub] = nb.subjectId ? await db.select().from(subjects).where(eq(subjects.id, nb.subjectId)) : [];
  const caption =
    opts.customText?.trim() ||
    `📘 نکته‌نامه جدید: ${nb.title}${sub ? `\n📚 درس: ${sub.name}${sub.teacher ? ` (${sub.teacher})` : ""}` : ""}${nb.description ? `\n\n${nb.description}` : ""}\n\n${nb.content.slice(0, 600)}${nb.content.length > 600 ? "…" : ""}`;

  if (opts.attachDocx) {
    let buf: Buffer | null = null;
    if (nb.docxFileId) {
      const [f] = await db.select().from(files).where(eq(files.id, nb.docxFileId));
      if (f?.data) buf = f.data;
    }
    if (!buf && nb.content.trim()) {
      const site = await getSite();
      buf = await buildNotebookDocx({
        siteName: site.siteName,
        title: nb.title,
        subject: sub?.name ?? "",
        teacher: sub?.teacher ?? "",
        dateText: formatJalali(new Date()),
        styleLabel: nb.style,
        content: nb.content,
      });
    }
    if (buf) {
      return sendDocumentToBale(buf, `${nb.title.slice(0, 60)}.docx`, caption, opts.chatId);
    }
  }
  return sendToBale(caption, opts.chatId);
}

export const POST = handler<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const user = await needUser();
  await needFeature("notebook");
  await ensureUpgradedSchema();
  const id = Number((await ctx.params).id);
  const b = schema.parse(await readJson(req));
  const [nb] = await db.select().from(notebooks).where(eq(notebooks.id, id));
  if (!nb) throw new HttpError(404, "نکته‌نامه یافت نشد.");

  if (b.action === "request" || b.action === "withdraw") {
    if (nb.userId !== user.id) throw new HttpError(403, "دسترسی ندارید.");
    if (b.action === "request") {
      if (!nb.content.trim()) throw new HttpError(400, "ابتدا متن نکته‌نامه را تکمیل کنید.");
      if (nb.status === "pending" || nb.status === "published") throw new HttpError(409, "درخواست انتشار قبلاً ثبت شده است.");
      await db.update(notebooks).set({ status: "pending", statusNote: null }).where(and(eq(notebooks.id, id), eq(notebooks.userId, user.id)));
    } else {
      if (nb.status !== "pending") throw new HttpError(409, "فقط درخواست در انتظار قابل بازپس‌گیری است.");
      await db.update(notebooks).set({ status: "draft" }).where(eq(notebooks.id, id));
    }
    await logAudit({ user, action: `notebooks.${b.action}`, entity: "notebooks", entityId: id });
    return { ok: true };
  }

  if (b.action === "publish_direct") {
    if (nb.userId !== user.id || !hasPerm(user, "notebooks")) throw new HttpError(403, "شما مجوز انتشار مستقیم ندارید؛ از «درخواست انتشار» استفاده کنید.");
    if (!nb.content.trim()) throw new HttpError(400, "ابتدا متن نکته‌نامه را تکمیل کنید.");
    await db.update(notebooks).set({ status: "published", publishedAt: new Date(), statusNote: null }).where(eq(notebooks.id, id));
    invalidatePublicHomeCache();
    await logAudit({ user, action: "notebooks.publish_direct", entity: "notebooks", entityId: id });
    return { ok: true };
  }

  if (b.action === "send_bale") {
    if (!hasPerm(user, "notebooks") && nb.userId !== user.id) throw new HttpError(403, "دسترسی ندارید.");
    if (!hasPerm(user, "notebooks")) throw new HttpError(403, "ارسال به کانال بله فقط برای کاربران دارای مجوز انتشار فعال است.");
    const r = await dispatchToBale(nb, { attachDocx: b.baleAttachDocx, chatId: b.baleChatId, customText: b.baleText });
    if (r.ok) {
      await db.update(notebooks).set({ baleSentAt: new Date(), statusNote: null }).where(eq(notebooks.id, id));
    } else {
      await db.update(notebooks).set({ statusNote: `ارسال به بله ناموفق: ${r.error}` }).where(eq(notebooks.id, id));
    }
    await logAudit({ user, action: "notebooks.send_bale", entity: "notebooks", entityId: id, result: r.ok ? "ok" : "failed", reason: r.error });
    if (!r.ok) throw new HttpError(502, r.error ?? "ارسال به بله ناموفق بود.");
    return { ok: true, message: "با موفقیت به کانال بله ارسال شد." };
  }

  if (!hasPerm(user, "notebooks")) throw new HttpError(403, "دسترسی ندارید.");

  if (b.action === "unpublish") {
    await db.update(notebooks).set({ status: "draft", statusNote: null }).where(eq(notebooks.id, id));
    invalidatePublicHomeCache();
    await logAudit({ user, action: "notebooks.unpublish", entity: "notebooks", entityId: id });
    return { ok: true };
  }

  if (nb.status !== "pending") throw new HttpError(409, "این مورد در انتظار تأیید نیست (از انتشار تکراری جلوگیری شد).");
  if (b.action === "reject") {
    await db.update(notebooks).set({ status: "failed", statusNote: b.note ?? "رد شد" }).where(and(eq(notebooks.id, id), eq(notebooks.status, "pending")));
    await logAudit({ user, action: "notebooks.reject", entity: "notebooks", entityId: id, reason: b.note });
    return { ok: true };
  }

  const moved = await db.update(notebooks).set({ status: "published", publishedAt: new Date(), statusNote: null }).where(and(eq(notebooks.id, id), eq(notebooks.status, "pending"))).returning({ id: notebooks.id });
  if (!moved.length) throw new HttpError(409, "انتشار تکراری.");
  invalidatePublicHomeCache();
  let baleMsg: string | undefined;
  if (b.bale && !nb.baleSentAt) {
    const r = await dispatchToBale(nb, { attachDocx: true });
    if (r.ok) await db.update(notebooks).set({ baleSentAt: new Date() }).where(eq(notebooks.id, id));
    else await db.update(notebooks).set({ statusNote: `ارسال به بله ناموفق: ${r.error}` }).where(eq(notebooks.id, id));
    baleMsg = r.ok ? "به بله ارسال شد." : `ارسال به بله ناموفق: ${r.error}`;
  }
  await logAudit({ user, action: "notebooks.approve", entity: "notebooks", entityId: id, reason: baleMsg });
  return { ok: true, message: baleMsg };
});
