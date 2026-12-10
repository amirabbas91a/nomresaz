"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookOpen, Bot, CheckCircle2, FileText, Loader2, Plus, Send, ShieldAlert, Trash2, Upload } from "lucide-react";
import { formatJalali } from "@/lib/jalali";
import type { ServiceInfo } from "@/lib/services";
import { ActionButton } from "./SimpleActions";
import { StatusBadge } from "./ui";
import { useToast } from "./Toast";

const SERVICE_STATE_LABEL: Record<ServiceInfo["state"], { label: string; cls: string }> = {
  connected: { label: "متصل و آزمایش‌شده", cls: "badge badge-ok" },
  configured: { label: "پیکربندی‌شده، آزمایش‌نشده", cls: "badge badge-info" },
  unconfigured: { label: "پیکربندی نشده", cls: "badge" },
  error: { label: "خطادار", cls: "badge badge-danger" },
};

type NotebookRow = {
  id: number;
  title: string;
  subjectName: string | null;
  ownerName: string;
  status: string;
  statusNote: string | null;
  baleSentAt: string | null;
  updatedAt: string;
};

type SubjectRow = {
  id: number;
  name: string;
  teacher: string | null;
  imageUrl: string | null;
  sortOrder: number;
  active: boolean;
};

type LogRow = {
  id: number;
  userName: string | null;
  action: string;
  result: string;
  reason: string | null;
  createdAt: string;
};

type Props = {
  notebooks: NotebookRow[];
  subjects: SubjectRow[];
  services: ServiceInfo[];
  logs: LogRow[];
  canManageSubjects: boolean;
  canManageSettings: boolean;
  baleReady: boolean;
  initialCfg: {
    hasOpenaiKey: boolean;
    openaiBaseUrl: string;
    openaiModel: string;
    openaiVisionModel: string;
    openaiSttModel: string;
    aiEnabled: boolean;
    ocrEnabled: boolean;
    sttEnabled: boolean;
    hasBaleToken: boolean;
    baleChatId: string;
    baleChannelUrl: string;
  };
};

export function AdminNotebookManager({
  notebooks,
  subjects: initialSubjects,
  services,
  logs,
  canManageSubjects,
  canManageSettings,
  baleReady,
  initialCfg,
}: Props) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<"notebooks" | "subjects" | "services" | "logs">("notebooks");

  // Subjects state
  const [subjects, setSubjects] = useState(initialSubjects);
  const [newSub, setNewSub] = useState({ name: "", teacher: "", imageUrl: "", sortOrder: subjects.length + 1 });
  const [subBusy, setSubBusy] = useState<string | null>(null);

  // Services config state
  const [cfg, setCfg] = useState({ ...initialCfg, openaiApiKey: "", baleBotToken: "" });
  const [savingCfg, setSavingCfg] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);

  async function uploadSubjectImg(file: File, onUrl: (url: string) => void) {
    setSubBusy("upload");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("public", "1");
      const r = await fetch("/api/files", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "خطا در آپلود");
      onUrl(j.url);
      toast("ok", "تصویر درس بارگذاری شد.");
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "خطا");
    }
    setSubBusy(null);
  }

  async function createSubject() {
    if (!newSub.name.trim()) return toast("error", "نام درس را وارد کنید.");
    setSubBusy("create");
    const r = await fetch("/api/crud/subjects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newSub, active: true }),
    });
    const j = await r.json().catch(() => ({}));
    setSubBusy(null);
    if (!r.ok) return toast("error", j.error ?? "خطا در افزودن درس");
    toast("ok", "درس افزوده شد.");
    setNewSub({ name: "", teacher: "", imageUrl: "", sortOrder: subjects.length + 2 });
    router.refresh();
  }

  async function saveSubject(s: SubjectRow) {
    setSubBusy(`save-${s.id}`);
    const r = await fetch(`/api/crud/subjects/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: s.name, teacher: s.teacher, imageUrl: s.imageUrl, sortOrder: s.sortOrder, active: s.active }),
    });
    setSubBusy(null);
    if (!r.ok) return toast("error", "خطا در ذخیره درس");
    toast("ok", `درس «${s.name}» ذخیره شد.`);
    router.refresh();
  }

  async function deleteSubject(id: number) {
    if (!confirm("این درس حذف شود؟")) return;
    const r = await fetch(`/api/crud/subjects/${id}`, { method: "DELETE" });
    if (r.ok) {
      setSubjects((p) => p.filter((x) => x.id !== id));
      toast("ok", "درس حذف شد.");
      router.refresh();
    }
  }

  async function saveConfig() {
    setSavingCfg(true);
    const r = await fetch("/api/admin/services/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cfg),
    });
    const j = await r.json().catch(() => ({}));
    setSavingCfg(false);
    if (!r.ok) return toast("error", j.error ?? "خطا در ذخیره تنظیمات");
    toast("ok", "تنظیمات سرویس‌ها با موفقیت ذخیره شد.");
    setCfg((c) => ({ ...c, openaiApiKey: "", baleBotToken: "" }));
    router.refresh();
  }

  async function testService(key: string) {
    setTesting(key);
    const r = await fetch("/api/admin/services/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const j = await r.json().catch(() => ({}));
    setTesting(null);
    if (!r.ok || !j.ok) toast("error", j.msg ?? j.error ?? "آزمایش ناموفق بود");
    else toast("ok", "اتصال با موفقیت تأیید شد.");
    router.refresh();
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="chip" aria-pressed={tab === "notebooks"} onClick={() => setTab("notebooks")}>
          <FileText size={15} className="me-1" /> نکته‌نامه‌ها ({notebooks.length})
        </button>
        {canManageSubjects && (
          <button type="button" className="chip" aria-pressed={tab === "subjects"} onClick={() => setTab("subjects")}>
            <BookOpen size={15} className="me-1" /> مدیریت درس‌ها ({subjects.length})
          </button>
        )}
        {canManageSettings && (
          <button type="button" className="chip" aria-pressed={tab === "services"} onClick={() => setTab("services")}>
            <Bot size={15} className="me-1" /> هوش مصنوعی و بله
          </button>
        )}
        <button type="button" className="chip" aria-pressed={tab === "logs"} onClick={() => setTab("logs")}>
          <ShieldAlert size={15} className="me-1" /> وضعیت و خطاها
        </button>
      </div>

      {tab === "notebooks" && (
        <div className="glass-solid tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>عنوان</th>
                <th>درس</th>
                <th>سازنده</th>
                <th>وضعیت</th>
                <th>به‌روزرسانی</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {notebooks.map((n) => (
                <tr key={n.id}>
                  <td className="font-bold">{n.title}</td>
                  <td>{n.subjectName ?? "—"}</td>
                  <td>{n.ownerName}</td>
                  <td>
                    <StatusBadge status={n.status} />
                    {n.baleSentAt && <span className="badge badge-info ms-1">ارسال‌شده به بله</span>}
                    {n.statusNote && <div className="mt-1 text-xs text-muted">{n.statusNote}</div>}
                  </td>
                  <td className="text-xs text-muted">{formatJalali(n.updatedAt)}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      <Link className="btn btn-sm" href={`/notebook/${n.id}`}>مشاهده</Link>
                      {n.status === "pending" && (
                        <>
                          <ActionButton className="btn btn-sm btn-primary" url={`/api/notebooks/${n.id}/status`} body={{ action: "approve" }} label="تأیید و انتشار" confirmText="منتشر شود؟" successText="منتشر شد." />
                          {baleReady && <ActionButton className="btn btn-sm" url={`/api/notebooks/${n.id}/status`} body={{ action: "approve", bale: true }} label="تأیید + بله" confirmText="منتشر و به بله ارسال شود؟" />}
                          <ActionButton className="btn btn-sm btn-danger" url={`/api/notebooks/${n.id}/status`} body={{ action: "reject", note: "نیازمند بازبینی" }} label="رد" confirmText="رد شود؟" />
                        </>
                      )}
                      {n.status === "published" && (
                        <>
                          <ActionButton className="btn btn-sm" url={`/api/notebooks/${n.id}/status`} body={{ action: "unpublish" }} label="لغو انتشار" confirmText="به پیش‌نویس برگردد؟" />
                          {baleReady && <ActionButton className="btn btn-sm" url={`/api/notebooks/${n.id}/status`} body={{ action: "send_bale", baleAttachDocx: true }} label="ارسال به بله" />}
                        </>
                      )}
                      <ActionButton className="btn btn-sm btn-danger" url={`/api/notebooks/${n.id}`} method="DELETE" label="حذف" confirmText="این نکته‌نامه حذف شود؟" />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "subjects" && canManageSubjects && (
        <div className="grid gap-5">
          <section className="glass-solid grid gap-3 p-5 sm:grid-cols-4">
            <h3 className="m-0 text-base font-extrabold sm:col-span-4">افزودن درس جدید</h3>
            <input className="input" placeholder="نام درس" value={newSub.name} onChange={(e) => setNewSub((s) => ({ ...s, name: e.target.value }))} />
            <input className="input" placeholder="نام استاد" value={newSub.teacher} onChange={(e) => setNewSub((s) => ({ ...s, teacher: e.target.value }))} />
            <div className="flex gap-2">
              <input className="input ltr flex-1" placeholder="آدرس تصویر" value={newSub.imageUrl} onChange={(e) => setNewSub((s) => ({ ...s, imageUrl: e.target.value }))} />
              <label className="btn btn-sm cursor-pointer">
                <Upload size={14} />
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadSubjectImg(f, (url) => setNewSub((s) => ({ ...s, imageUrl: url }))); }} />
              </label>
            </div>
            <button type="button" className="btn btn-primary" onClick={createSubject} disabled={!!subBusy}>
              <Plus size={16} />
              افزودن درس
            </button>
          </section>

          <div className="grid gap-3">
            {subjects.map((s) => (
              <div key={s.id} className="glass-solid flex flex-wrap items-center gap-3 p-4">
                {s.imageUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={s.imageUrl} alt={s.name} className="h-12 w-12 rounded-xl object-cover" />
                )}
                <input
                  className="input !w-36"
                  value={s.name}
                  onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)))}
                  aria-label="نام درس"
                />
                <input
                  className="input !w-40"
                  placeholder="استاد"
                  value={s.teacher ?? ""}
                  onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? { ...x, teacher: e.target.value } : x)))}
                  aria-label="نام استاد"
                />
                <input
                  className="input ltr !w-44"
                  placeholder="آدرس تصویر"
                  value={s.imageUrl ?? ""}
                  onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? { ...x, imageUrl: e.target.value } : x)))}
                  aria-label="تصویر درس"
                />
                <label className="btn btn-sm cursor-pointer">
                  <Upload size={14} />
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadSubjectImg(f, (url) => setSubjects((p) => p.map((x) => (x.id === s.id ? { ...x, imageUrl: url } : x)))); }} />
                </label>
                <input
                  type="number"
                  className="input !w-20"
                  value={s.sortOrder}
                  onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? { ...x, sortOrder: Number(e.target.value) } : x)))}
                  aria-label="ترتیب"
                />
                <label className="flex items-center gap-1.5 text-xs font-bold">
                  <input type="checkbox" checked={s.active} onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? { ...x, active: e.target.checked } : x)))} />
                  فعال
                </label>
                <span className="flex-1" />
                <button type="button" className="btn btn-sm btn-primary" onClick={() => saveSubject(s)} disabled={subBusy === `save-${s.id}`}>
                  ذخیره
                </button>
                <button type="button" className="btn btn-sm btn-danger" onClick={() => deleteSubject(s.id)} aria-label="حذف">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "services" && canManageSettings && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="glass-solid grid gap-4 p-5">
            <h3 className="m-0 text-base font-extrabold">تنظیمات هوش مصنوعی، OCR و صدا</h3>
            <div>
              <label className="label">کلید API هوش مصنوعی {cfg.hasOpenaiKey ? <span className="badge badge-ok ms-1">ثبت‌شده</span> : <span className="badge badge-warn ms-1">ثبت‌نشده</span>}</label>
              <input type="password" className="input ltr" placeholder="برای تغییر، کلید جدید (sk-...) وارد کنید" value={cfg.openaiApiKey} onChange={(e) => setCfg((c) => ({ ...c, openaiApiKey: e.target.value }))} />
            </div>
            <div>
              <label className="label">آدرس پایه سرویس (Base URL)</label>
              <input className="input ltr" value={cfg.openaiBaseUrl} onChange={(e) => setCfg((c) => ({ ...c, openaiBaseUrl: e.target.value }))} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label">مدل متن</label>
                <input className="input ltr" value={cfg.openaiModel} onChange={(e) => setCfg((c) => ({ ...c, openaiModel: e.target.value }))} />
              </div>
              <div>
                <label className="label">مدل OCR</label>
                <input className="input ltr" value={cfg.openaiVisionModel} onChange={(e) => setCfg((c) => ({ ...c, openaiVisionModel: e.target.value }))} />
              </div>
              <div>
                <label className="label">مدل تبدیل صدا</label>
                <input className="input ltr" value={cfg.openaiSttModel} onChange={(e) => setCfg((c) => ({ ...c, openaiSttModel: e.target.value }))} />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-sm font-bold">
              <label className="flex items-center gap-2"><input type="checkbox" checked={cfg.aiEnabled} onChange={(e) => setCfg((c) => ({ ...c, aiEnabled: e.target.checked }))} />پردازش متن فعال</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={cfg.ocrEnabled} onChange={(e) => setCfg((c) => ({ ...c, ocrEnabled: e.target.checked }))} />OCR تصویر فعال</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={cfg.sttEnabled} onChange={(e) => setCfg((c) => ({ ...c, sttEnabled: e.target.checked }))} />تبدیل صدا فعال</label>
            </div>
          </section>

          <section className="glass-solid grid content-start gap-4 p-5">
            <h3 className="m-0 text-base font-extrabold">تنظیمات کانال و ربات بله</h3>
            <div>
              <label className="label">توکن ربات بله {cfg.hasBaleToken ? <span className="badge badge-ok ms-1">ثبت‌شده</span> : <span className="badge badge-warn ms-1">ثبت‌نشده</span>}</label>
              <input type="password" className="input ltr" placeholder="برای تغییر، توکن ربات را وارد کنید" value={cfg.baleBotToken} onChange={(e) => setCfg((c) => ({ ...c, baleBotToken: e.target.value }))} />
            </div>
            <div>
              <label className="label">شناسه کانال مقصد (Chat ID / @username)</label>
              <input className="input ltr" value={cfg.baleChatId} onChange={(e) => setCfg((c) => ({ ...c, baleChatId: e.target.value }))} placeholder="@moaalem2" />
            </div>
            <div>
              <label className="label">لینک عمومی کانال بله</label>
              <input className="input ltr" value={cfg.baleChannelUrl} onChange={(e) => setCfg((c) => ({ ...c, baleChannelUrl: e.target.value }))} />
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <button type="button" className="btn btn-primary" onClick={saveConfig} disabled={savingCfg}>
                {savingCfg ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />}
                ذخیره تنظیمات
              </button>
              <button type="button" className="btn" onClick={() => testService("ai")} disabled={!!testing}>
                {testing === "ai" && <Loader2 size={14} className="spin" />}آزمایش هوش مصنوعی
              </button>
              <button type="button" className="btn" onClick={() => testService("bale")} disabled={!!testing}>
                {testing === "bale" && <Loader2 size={14} className="spin" />}<Send size={14} />آزمایش بله
              </button>
            </div>
          </section>
        </div>
      )}

      {tab === "logs" && (
        <div className="grid gap-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {services.map((s) => (
              <div key={s.key} className="glass-solid flex items-center justify-between gap-3 p-4">
                <div>
                  <div className="font-bold">{s.label}</div>
                  <div className="text-xs text-muted">{s.detail}</div>
                </div>
                <span className={SERVICE_STATE_LABEL[s.state].cls}>{SERVICE_STATE_LABEL[s.state].label}</span>
              </div>
            ))}
          </div>

          <div className="glass-solid tbl-wrap">
            <table className="tbl">
              <thead>
                <tr><th>کاربر</th><th>عملیات</th><th>نتیجه</th><th>توضیح / خطا</th><th>زمان</th></tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td>{l.userName ?? "سیستم"}</td>
                    <td className="ltr text-end">{l.action}</td>
                    <td><span className={l.result === "ok" ? "badge badge-ok" : "badge badge-danger"}>{l.result}</span></td>
                    <td className="text-xs text-muted">{l.reason ?? "—"}</td>
                    <td className="text-xs text-muted">{formatJalali(l.createdAt, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
