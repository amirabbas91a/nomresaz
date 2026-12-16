import { desc } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { pages } from "@/db/schema";
import { HttpError, handler, needPerm, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { deleteBaleWebhook, getBaleWebhookInfo, setBaleWebhook } from "@/lib/bale";
import {
  getBaleHashtagRules,
  getBaleSyncLogs,
  getBaleSyncSettings,
  processBaleUpdate,
  saveBaleHashtagRules,
  saveBaleSyncSettings,
  syncRecentBaleUpdates,
  type BaleHashtagRule,
  type BaleTarget,
} from "@/lib/bale-ingest";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getActiveSubjects, getServicesConfig } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  await ensureUpgradedSchema();
  await needPerm("settings");
  const [rules, syncSettings, logs, activeSubjects, allPages, svc, webhookInfo] = await Promise.all([
    getBaleHashtagRules(),
    getBaleSyncSettings(),
    getBaleSyncLogs(),
    getActiveSubjects(),
    db.select({ id: pages.id, slug: pages.slug, title: pages.title, status: pages.status }).from(pages).orderBy(desc(pages.createdAt)),
    getServicesConfig(),
    getBaleWebhookInfo(),
  ]);

  return {
    rules,
    syncSettings: {
      enabled: syncSettings.enabled,
      hasWebhookSecret: !!syncSettings.webhookSecret,
      allowedChatIds: syncSettings.allowedChatIds,
      defaultTarget: syncSettings.defaultTarget,
      autoPublish: syncSettings.autoPublish,
    },
    logs,
    subjects: activeSubjects.map((s) => ({ id: s.id, name: s.name })),
    pages: allPages,
    botConfigured: !!svc.baleBotToken,
    baleChatId: svc.baleChatId || "",
    webhookInfo: webhookInfo.ok ? webhookInfo.result : null,
    webhookError: webhookInfo.ok ? null : webhookInfo.description,
  };
});

const ruleSchema = z.object({
  id: z.string().min(1).max(80),
  hashtag: z.string().trim().min(1).max(80),
  aliases: z.array(z.string().trim().min(1).max(80)).optional(),
  target: z.enum(["library", "football", "assignments", "announcements", "lessons", "tips", "contests", "page"]),
  pageSlug: z.string().trim().max(120).optional(),
  defaultSubjectId: z.number().int().positive().nullable().optional(),
  label: z.string().trim().max(80).optional(),
  enabled: z.boolean(),
  builtin: z.boolean().optional(),
});

export const POST = handler(async (req) => {
  await ensureUpgradedSchema();
  const user = await needPerm("settings");
  const body = (await readJson(req)) as Record<string, unknown>;
  const action = String(body.action || "");

  if (action === "save_rules") {
    const parsed = z.array(ruleSchema).parse(body.rules);
    const cleaned: BaleHashtagRule[] = parsed.map((r) => ({
      ...r,
      hashtag: r.hashtag.replace(/^#+/, "").trim(),
      aliases: (r.aliases ?? []).map((a) => a.replace(/^#+/, "").trim()).filter(Boolean),
    }));
    await saveBaleHashtagRules(cleaned);
    await logAudit({ user, action: "bale.rules.update", entity: "bale", result: "ok" });
    return { ok: true, rules: cleaned };
  }

  if (action === "save_settings") {
    const allowedChatIds = Array.isArray(body.allowedChatIds)
      ? body.allowedChatIds.map((x) => String(x).trim()).filter(Boolean)
      : String(body.allowedChatIdsRaw || "")
          .split(/[\n,،]+/)
          .map((x) => x.trim())
          .filter(Boolean);
    const defaultTarget = (String(body.defaultTarget ?? "") as BaleTarget | "");
    const next = await saveBaleSyncSettings({
      enabled: body.enabled !== false,
      allowedChatIds,
      defaultTarget,
      autoPublish: body.autoPublish !== false,
    });
    await logAudit({ user, action: "bale.settings.update", entity: "bale", result: "ok" });
    return {
      ok: true,
      syncSettings: {
        enabled: next.enabled,
        hasWebhookSecret: !!next.webhookSecret,
        allowedChatIds: next.allowedChatIds,
        defaultTarget: next.defaultTarget,
        autoPublish: next.autoPublish,
      },
    };
  }

  if (action === "set_webhook") {
    const syncCfg = await getBaleSyncSettings();
    const baseUrl = String(body.baseUrl || "").trim().replace(/\/$/, "");
    if (!baseUrl.startsWith("https://")) {
      throw new HttpError(400, "آدرس سایت برای وب‌هوک باید با https:// شروع شود.");
    }
    const webhookUrl = `${baseUrl}/api/bale/webhook?secret=${syncCfg.webhookSecret}`;
    const res = await setBaleWebhook(webhookUrl);
    if (!res.ok) throw new HttpError(400, res.description || "خطا در ثبت وب‌هوک بله.");
    await logAudit({ user, action: "bale.webhook.set", entity: "bale", result: "ok" });
    return { ok: true, webhookUrl: `${baseUrl}/api/bale/webhook?secret=***` };
  }

  if (action === "delete_webhook") {
    const res = await deleteBaleWebhook();
    if (!res.ok) throw new HttpError(400, res.description || "خطا در حذف وب‌هوک بله.");
    await logAudit({ user, action: "bale.webhook.delete", entity: "bale", result: "ok" });
    return { ok: true };
  }

  if (action === "sync_now") {
    const out = await syncRecentBaleUpdates();
    if (!out.ok) throw new HttpError(400, out.error || "خطا در همگام‌سازی بله.");
    await logAudit({ user, action: "bale.sync.manual", entity: "bale", result: "ok" });
    return out;
  }

  if (action === "test_sample") {
    const text = String(body.text || "").trim();
    if (!text) throw new HttpError(400, "متن نمونه را وارد کنید.");
    const out = await processBaleUpdate(
      {
        message: {
          message_id: Date.now(),
          chat: { id: "admin-test", type: "channel" },
          text,
        },
      },
      { skipDedupe: true, skipAuthCheck: true },
    );
    return { ok: true, ...out };
  }

  throw new HttpError(400, "عملیات نامعتبر است.");
});
