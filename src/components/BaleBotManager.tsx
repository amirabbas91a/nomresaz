"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { BaleHashtagRule, BaleSyncLog, BaleTarget } from "@/lib/bale-ingest";

type SubjectOpt = { id: number; name: string };
type PageOpt = { id: number; slug: string; title: string; status: string };
type WebhookInfo = { url?: string; pending_update_count?: number; last_error_message?: string } | null;

type ApiState = {
  rules: BaleHashtagRule[];
  syncSettings: {
    enabled: boolean;
    hasWebhookSecret?: boolean;
    allowedChatIds: string[];
    defaultTarget: BaleTarget | "";
    autoPublish: boolean;
  };
  logs: BaleSyncLog[];
  subjects: SubjectOpt[];
  pages: PageOpt[];
  botConfigured: boolean;
  baleChatId: string;
  webhookInfo: WebhookInfo;
  webhookError?: string | null;
};

const TARGET_OPTIONS: { value: BaleTarget; label: string }[] = [
  { value: "library", label: "کتابخانه (/library)" },
  { value: "football", label: "لذت فوتبال (/football)" },
  { value: "assignments", label: "تکالیف (/assignments)" },
  { value: "announcements", label: "اطلاعیه‌ها (/announcements)" },
  { value: "lessons", label: "درس‌خانه (/lessons)" },
  { value: "tips", label: "نکته‌های درسی (/tips)" },
  { value: "contests", label: "مسابقات (/contests)" },
  { value: "page", label: "صفحه اختصاصی (/p/slug)" },
];

export function BaleBotManager() {
  const [data, setData] = useState<ApiState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [rules, setRules] = useState<BaleHashtagRule[]>([]);
  const [enabled, setEnabled] = useState(true);
  const [autoPublish, setAutoPublish] = useState(true);
  const [allowedChatsRaw, setAllowedChatsRaw] = useState("");
  const [defaultTarget, setDefaultTarget] = useState<BaleTarget | "">("tips");

  // New custom rule inputs
  const [newTag, setNewTag] = useState("");
  const [newAliases, setNewAliases] = useState("");
  const [newTarget, setNewTarget] = useState<BaleTarget>("page");
  const [newPageSlug, setNewPageSlug] = useState("");
  const [newSubjectId, setNewSubjectId] = useState<string>("");

  // Sample test
  const [sampleText, setSampleText] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/bale");
      const json = (await res.json()) as ApiState & { error?: string };
      if (!res.ok) throw new Error(json.error || "خطا در دریافت اطلاعات");
      setData(json);
      setRules(json.rules);
      setEnabled(json.syncSettings.enabled);
      setAutoPublish(json.syncSettings.autoPublish);
      setAllowedChatsRaw(json.syncSettings.allowedChatIds.join(", "));
      setDefaultTarget(json.syncSettings.defaultTarget || "");
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "خطا" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/bale")
      .then(async (res) => {
        const json = (await res.json()) as ApiState & { error?: string };
        if (!res.ok) throw new Error(json.error || "خطا در دریافت اطلاعات");
        return json;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
        setRules(json.rules);
        setEnabled(json.syncSettings.enabled);
        setAutoPublish(json.syncSettings.autoPublish);
        setAllowedChatsRaw(json.syncSettings.allowedChatIds.join(", "));
        setDefaultTarget(json.syncSettings.defaultTarget || "");
      })
      .catch((e: unknown) => {
        if (!active) return;
        setMsg({ ok: false, text: e instanceof Error ? e.message : "خطا" });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function postAction(payload: Record<string, unknown>, successText: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/bale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string; imported?: number; checked?: number; handled?: boolean; reason?: string };
      if (!res.ok) throw new Error(json.error || "عملیات ناموفق بود.");
      let text = successText;
      if (payload.action === "sync_now") {
        text = `همگام‌سازی انجام شد: ${json.checked ?? 0} پیام بررسی و ${json.imported ?? 0} مورد منتشر شد.`;
      } else if (payload.action === "test_sample") {
        text = json.handled ? "پیام نمونه با موفقیت در بخش مربوطه ثبت شد!" : `ثبت نشد: ${json.reason || "هشتگ نامعتبر"}`;
      }
      setMsg({ ok: payload.action === "test_sample" ? !!json.handled : true, text });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "خطا" });
    } finally {
      setBusy(false);
    }
  }

  function addCustomRule() {
    const cleanTag = newTag.replace(/^#+/, "").trim();
    if (!cleanTag) {
      setMsg({ ok: false, text: "نام هشتگ را وارد کنید." });
      return;
    }
    if (newTarget === "page" && !newPageSlug.trim()) {
      setMsg({ ok: false, text: "برای صفحه اختصاصی، نشانی (slug) صفحه را وارد کنید." });
      return;
    }
    const rule: BaleHashtagRule = {
      id: `custom-${Date.now()}`,
      hashtag: cleanTag,
      aliases: newAliases
        .split(/[،,]+/)
        .map((s) => s.replace(/^#+/, "").trim())
        .filter(Boolean),
      target: newTarget,
      pageSlug: newTarget === "page" ? newPageSlug.trim().replace(/^\/+/, "") : undefined,
      defaultSubjectId: newSubjectId ? Number(newSubjectId) : null,
      label: cleanTag,
      enabled: true,
      builtin: false,
    };
    const next = [...rules, rule];
    setRules(next);
    setNewTag("");
    setNewAliases("");
    setNewPageSlug("");
    setNewSubjectId("");
    void postAction({ action: "save_rules", rules: next }, "هشتگ سفارشی اضافه و ذخیره شد.");
  }

  function updateRule(id: string, patch: Partial<BaleHashtagRule>) {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function removeRule(id: string) {
    const next = rules.filter((r) => r.id !== id);
    setRules(next);
    void postAction({ action: "save_rules", rules: next }, "قانون هشتگ حذف شد.");
  }

  if (loading && !data) {
    return <div className="glass-solid p-6 text-sm text-muted">در حال بارگذاری تنظیمات ربات بله...</div>;
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "https://nomresaz.cv";

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`p-3.5 rounded-xl text-sm font-medium border ${
            msg.ok ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* 1. Connection & Webhook */}
      <section className="glass-solid p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-base">وضعیت اتصال و وب‌هوک ربات بله</h2>
            <p className="text-xs text-muted mt-0.5">
              هر پیامی در کانال یا ربات بله با هشتگ مشخص‌شده ارسال شود، بلافاصله در صفحه مربوطه در سایت منتشر می‌شود.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className={`badge ${data?.botConfigured ? "badge-ok" : "badge-warn"}`}>
              {data?.botConfigured ? "توکن ربات متصل است" : "توکن ربات تنظیم نشده"}
            </span>
            {data?.baleChatId && <span className="badge">چت پیش‌فرض: {data.baleChatId}</span>}
          </div>
        </div>

        {!data?.botConfigured && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>ابتدا توکن ربات بله و آیدی کانال را در مرکز قابلیت‌ها وارد کنید.</span>
            <Link href="/admin/features" className="btn btn-sm btn-primary">
              رفتن به مرکز قابلیت‌ها
            </Link>
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2 text-xs bg-black/5 dark:bg-white/5 p-3.5 rounded-xl">
          <div>
            <div className="text-muted mb-1">وضعیت وب‌هوک فعلی در بله:</div>
            <div className="font-mono ltr text-end break-all">
              {data?.webhookInfo?.url ? data.webhookInfo.url.replace(/secret=[^&]+/, "secret=***") : "ثبت نشده (می‌توانید ثبت کنید یا دستی همگام‌سازی کنید)"}
            </div>
            {data?.webhookInfo?.last_error_message && (
              <div className="text-rose-500 mt-1">آخرین خطای بله: {data.webhookInfo.last_error_message}</div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy || !data?.botConfigured}
              onClick={() => postAction({ action: "set_webhook", baseUrl: origin }, "وب‌هوک ربات بله با موفقیت ثبت شد!")}
              className="btn btn-primary btn-sm"
            >
              ثبت خودکار وب‌هوک روی {origin.replace(/^https?:\/\//, "")}
            </button>
            <button
              type="button"
              disabled={busy || !data?.botConfigured}
              onClick={() => postAction({ action: "sync_now" }, "همگام‌سازی انجام شد.")}
              className="btn btn-sm"
            >
              دریافت پیام‌های اخیر (دستی)
            </button>
            {data?.webhookInfo?.url && (
              <button
                type="button"
                disabled={busy}
                onClick={() => postAction({ action: "delete_webhook" }, "وب‌هوک حذف شد.")}
                className="btn btn-sm text-rose-500"
              >
                حذف وب‌هوک
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 2. Sync Settings */}
      <section className="glass-solid p-5 space-y-4">
        <h2 className="font-bold text-base">تنظیمات دریافت و تشخیص خودکار</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="w-4 h-4" />
            <span>دریافت خودکار پیام‌های بله فعال باشد</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" checked={autoPublish} onChange={(e) => setAutoPublish(e.target.checked)} className="w-4 h-4" />
            <span>انتشار فوری در سایت (در صورت غیرفعال بودن، به صورت پیش‌نویس ذخیره می‌شود)</span>
          </label>
          <div>
            <label className="label">چت‌ها و کانال‌های مجاز اضافه (آیدی عددی با ویرگول)</label>
            <input
              className="input ltr text-end"
              value={allowedChatsRaw}
              onChange={(e) => setAllowedChatsRaw(e.target.value)}
              placeholder="-100123456789, 987654321"
            />
          </div>
          <div>
            <label className="label">مقصد پیش‌فرض وقتی پیام فقط هشتگ درس دارد (مثلاً #فارسی بدون #کتابخانه)</label>
            <select
              className="input"
              value={defaultTarget}
              onChange={(e) => setDefaultTarget(e.target.value as BaleTarget | "")}
            >
              <option value="">هیچ‌کدام (حتماً هشتگ بخش لازم است)</option>
              {TARGET_OPTIONS.filter((o) => o.value !== "page").map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              postAction(
                { action: "save_settings", enabled, autoPublish, allowedChatIdsRaw: allowedChatsRaw, defaultTarget },
                "تنظیمات همگام‌سازی ذخیره شد.",
              )
            }
            className="btn btn-primary btn-sm"
          >
            ذخیره تنظیمات
          </button>
        </div>
      </section>

      {/* 3. Hashtag Rules */}
      <section className="glass-solid p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-base">قوانین هشتگ‌ها (هدایت به صفحه مورد نظر)</h2>
            <p className="text-xs text-muted mt-0.5">
              هشتگ‌های پیش‌فرض و هشتگ‌های سفارشی ساخته‌شده توسط مدیر و مالک. پشتیبانی کامل از فاصله و زیرخط (مثلاً #لذت فوتبال یا #لذت_فوتبال).
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => postAction({ action: "save_rules", rules }, "تغییرات قوانین هشتگ ذخیره شد.")}
            className="btn btn-primary btn-sm"
          >
            ذخیره همه قوانین
          </button>
        </div>

        <div className="space-y-2.5">
          {rules.map((r) => (
            <div key={r.id} className="p-3 rounded-xl border border-black/10 dark:border-white/10 grid gap-2.5 md:grid-cols-12 items-center">
              <div className="md:col-span-3 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={r.enabled}
                  onChange={(e) => updateRule(r.id, { enabled: e.target.checked })}
                  className="w-4 h-4 shrink-0"
                />
                <input
                  className="input py-1.5 text-sm font-bold"
                  value={r.hashtag}
                  onChange={(e) => updateRule(r.id, { hashtag: e.target.value })}
                  placeholder="هشتگ"
                />
              </div>
              <div className="md:col-span-3">
                <input
                  className="input py-1.5 text-xs"
                  value={(r.aliases ?? []).join("، ")}
                  onChange={(e) =>
                    updateRule(r.id, {
                      aliases: e.target.value
                        .split(/[،,]+/)
                        .map((s) => s.replace(/^#+/, "").trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="هشتگ‌های معادل (با ویرگول)"
                />
              </div>
              <div className="md:col-span-3">
                <select
                  className="input py-1.5 text-xs"
                  value={r.target}
                  onChange={(e) => updateRule(r.id, { target: e.target.value as BaleTarget })}
                >
                  {TARGET_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                {r.target === "page" ? (
                  <input
                    className="input py-1.5 text-xs ltr text-end"
                    value={r.pageSlug || ""}
                    onChange={(e) => updateRule(r.id, { pageSlug: e.target.value })}
                    placeholder="slug صفحه"
                    list="bale-pages-list"
                  />
                ) : (
                  <select
                    className="input py-1.5 text-xs"
                    value={r.defaultSubjectId ?? ""}
                    onChange={(e) => updateRule(r.id, { defaultSubjectId: e.target.value ? Number(e.target.value) : null })}
                  >
                    <option value="">درس پیش‌فرض (اختیاری)</option>
                    {data?.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="md:col-span-1 flex justify-end">
                {!r.builtin ? (
                  <button type="button" onClick={() => removeRule(r.id)} className="btn btn-sm text-rose-500">
                    حذف
                  </button>
                ) : (
                  <span className="text-[11px] text-muted">پیش‌فرض</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <datalist id="bale-pages-list">
          {data?.pages.map((p) => (
            <option key={p.id} value={p.slug}>
              {p.title}
            </option>
          ))}
        </datalist>

        {/* Add New Custom Hashtag */}
        <div className="p-4 rounded-xl bg-black/5 dark:bg-white/5 space-y-3">
          <div className="font-bold text-sm">افزودن هشتگ سفارشی جدید</div>
          <div className="grid gap-2.5 md:grid-cols-5">
            <input
              className="input text-sm"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="نام هشتگ (مثلاً المپیاد)"
            />
            <input
              className="input text-xs"
              value={newAliases}
              onChange={(e) => setNewAliases(e.target.value)}
              placeholder="معادل‌ها (اختیاری)"
            />
            <select
              className="input text-xs"
              value={newTarget}
              onChange={(e) => setNewTarget(e.target.value as BaleTarget)}
            >
              {TARGET_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {newTarget === "page" ? (
              <input
                className="input text-xs ltr text-end"
                value={newPageSlug}
                onChange={(e) => setNewPageSlug(e.target.value)}
                placeholder="نشانی صفحه (مثلاً olympiad)"
                list="bale-pages-list"
              />
            ) : (
              <select className="input text-xs" value={newSubjectId} onChange={(e) => setNewSubjectId(e.target.value)}>
                <option value="">درس پیش‌فرض (اختیاری)</option>
                {data?.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <button type="button" disabled={busy} onClick={addCustomRule} className="btn btn-primary btn-sm">
              + افزودن هشتگ
            </button>
          </div>
        </div>
      </section>

      {/* 4. Subject Hashtags */}
      <section className="glass-solid p-5 space-y-3">
        <h2 className="font-bold text-base">هشتگ‌های خودکار درس‌ها</h2>
        <p className="text-xs text-muted">
          ربات به صورت خودکار هشتگ هر درس را در متن پیام تشخیص می‌دهد و مطلب را به همان درس متصل می‌کند:
        </p>
        <div className="flex flex-wrap gap-2">
          {data?.subjects.map((s) => (
            <span key={s.id} className="badge">
              #{s.name.replace(/\s+/g, "_")} / #{s.name}
            </span>
          ))}
        </div>
      </section>

      {/* 5. Test Sample */}
      <section className="glass-solid p-5 space-y-3">
        <h2 className="font-bold text-base">تست سریع ارسال پیام با هشتگ</h2>
        <textarea
          className="input min-h-[88px] text-sm"
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
          placeholder={"مثال:\nجزوه خلاصه فصل اول زیست\nاین جزوه شامل نکات کلیدی امتحان نوبت اول است.\n#کتابخانه #علوم"}
        />
        <div className="flex justify-end">
          <button
            type="button"
            disabled={busy || !sampleText.trim()}
            onClick={() => postAction({ action: "test_sample", text: sampleText }, "تست انجام شد.")}
            className="btn btn-primary btn-sm"
          >
            تست و انتشار نمونه در سایت
          </button>
        </div>
      </section>

      {/* 6. Sync Logs */}
      <section className="glass-solid p-5 space-y-3">
        <h2 className="font-bold text-base">تاریخچه پیام‌های دریافت‌شده از بله</h2>
        {!data?.logs.length ? (
          <div className="text-xs text-muted">هنوز پیامی از بله دریافت نشده است.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>عنوان</th>
                  <th>هشتگ‌ها</th>
                  <th>درس</th>
                  <th>مقصد</th>
                  <th>زمان</th>
                </tr>
              </thead>
              <tbody>
                {data.logs.map((l) => (
                  <tr key={l.id}>
                    <td className="font-medium">{l.title}</td>
                    <td className="text-xs text-muted">{l.hashtags.map((h) => `#${h}`).join(" ")}</td>
                    <td className="text-xs">{l.subjectName || "—"}</td>
                    <td>
                      {l.url ? (
                        <Link href={l.url} className="text-xs font-bold text-brand2 underline">
                          {l.target}
                        </Link>
                      ) : (
                        <span className="text-xs">{l.target}</span>
                      )}
                    </td>
                    <td className="text-xs text-muted ltr text-end">{new Date(l.at).toLocaleString("fa-IR")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
