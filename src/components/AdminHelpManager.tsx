"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, Film, HardDrive, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { fa, formatJalali } from "@/lib/jalali";
import { ChunkedUploader } from "./ChunkedUploader";
import { StatCard, StatusBadge } from "./ui";
import { useToast } from "./Toast";

export const HELP_CATEGORIES: Record<string, string> = {
  start: "شروع کار",
  profile: "حساب و پروفایل",
  surveys: "نظرسنجی",
  lessons: "درس‌خانه",
  library: "کتابخانه",
  exams: "آزمون‌ها",
  student: "امکانات دانش‌آموزی",
  admin: "پنل مدیران",
  owner: "پنل مالک",
};

type GuideRow = {
  id: number;
  title: string;
  summary: string | null;
  body: string;
  category: string;
  videoFileId: string | null;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  visibility: string;
  status: string;
  views: number;
  sortOrder: number;
  updatedAt: string;
};

type Props = {
  guides: GuideRow[];
  stats: { videoCount: number; usedMb: number; quotaMb: number; maxFileMb: number; activeUploads: number; errorCount: number };
  isOwner: boolean;
};

export function AdminHelpManager({ guides, stats, isOwner }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({
    id: null as number | null,
    title: "",
    summary: "",
    body: "",
    category: "start",
    videoFileId: null as string | null,
    videoUrl: "",
    thumbnailUrl: "",
    visibility: "public",
    status: "published",
    sortOrder: 0,
  });
  const [saving, setSaving] = useState(false);
  const [limits, setLimits] = useState({ maxFileMb: stats.maxFileMb, quotaPerAdminMb: stats.quotaMb });

  async function saveGuide() {
    if (!form.title.trim()) return toast("error", "عنوان راهنما را وارد کنید.");
    setSaving(true);
    const r = await fetch(form.id ? `/api/admin/help/${form.id}` : "/api/admin/help", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.title,
        summary: form.summary || null,
        body: form.body,
        category: form.category,
        videoFileId: form.videoFileId,
        videoUrl: form.videoUrl || null,
        thumbnailUrl: form.thumbnailUrl || null,
        visibility: form.visibility,
        status: form.status,
        sortOrder: Number(form.sortOrder) || 0,
      }),
    });
    const j = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) return toast("error", j.error ?? "خطا در ذخیره");
    toast("ok", "راهنما ذخیره شد.");
    setForm({ id: null, title: "", summary: "", body: "", category: "start", videoFileId: null, videoUrl: "", thumbnailUrl: "", visibility: "public", status: "published", sortOrder: 0 });
    router.refresh();
  }

  async function removeGuide(id: number) {
    if (!confirm("این راهنما حذف شود؟")) return;
    const r = await fetch(`/api/admin/help/${id}`, { method: "DELETE" });
    if (r.ok) {
      toast("ok", "حذف شد.");
      router.refresh();
    }
  }

  async function saveLimits() {
    const r = await fetch("/api/admin/help", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(limits),
    });
    if (r.ok) toast("ok", "سهمیه و سقف حجم ذخیره شد.");
    else toast("error", "خطا در ذخیره سهمیه");
  }

  return (
    <div className="grid gap-6">
      {/* Real Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="تعداد راهنماها" value={guides.length} icon={<Film size={20} />} />
        <StatCard label="فضای مصرفی (MB)" value={stats.usedMb} hint={`سهمیه: ${fa(stats.quotaMb)} MB`} icon={<HardDrive size={20} />} tone="teal" />
        <StatCard label="بارگذاری جاری" value={stats.activeUploads} icon={<Upload size={20} />} tone="warn" />
        <StatCard label="خطا / ناموفق" value={stats.errorCount} icon={<Eye size={20} />} tone="ok" />
      </div>

      {/* Create / Edit Form + Chunked Video Uploader */}
      <section className="glass-solid grid gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-base font-extrabold">{form.id ? "ویرایش راهنما" : "افزودن راهنما / ویدئوی آموزشی جدید"}</h2>
          {form.id && (
            <button type="button" className="btn btn-sm" onClick={() => setForm({ id: null, title: "", summary: "", body: "", category: "start", videoFileId: null, videoUrl: "", thumbnailUrl: "", visibility: "public", status: "published", sortOrder: 0 })}>
              انصراف از ویرایش
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">عنوان راهنما</label>
            <input className="input" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          </div>
          <div>
            <label className="label">دسته‌بندی</label>
            <select className="input" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
              {Object.entries(HELP_CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">خلاصه کوتاه</label>
            <input className="input" value={form.summary} onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">متن آموزشی کامل (Markdown)</label>
            <textarea className="input" rows={5} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} />
          </div>
          <div className="sm:col-span-2">
            <ChunkedUploader
              accept="video/mp4,video/webm"
              label="آپلود ویدئوی حجیم (چندبخشی و ادامه‌پذیر)"
              isPublic={form.visibility === "public"}
              onUploaded={(res) => setForm((f) => ({ ...f, videoFileId: res.fileId, videoUrl: res.url }))}
            />
          </div>
          <div>
            <label className="label">یا نشانی مستقیم ویدئو</label>
            <input className="input ltr" value={form.videoUrl} onChange={(e) => setForm((f) => ({ ...f, videoUrl: e.target.value }))} placeholder="/api/files/... یا https://..." />
          </div>
          <div>
            <label className="label">تصویر بندانگشتی (Thumbnail)</label>
            <input className="input ltr" value={form.thumbnailUrl} onChange={(e) => setForm((f) => ({ ...f, thumbnailUrl: e.target.value }))} placeholder="https://..." />
          </div>
          <div>
            <label className="label">سطح دسترسی</label>
            <select className="input" value={form.visibility} onChange={(e) => setForm((f) => ({ ...f, visibility: e.target.value }))}>
              <option value="public">عمومی (همه)</option>
              <option value="auth">فقط کاربران واردشده</option>
              <option value="staff">فقط مدیران</option>
            </select>
          </div>
          <div>
            <label className="label">وضعیت انتشار</label>
            <select className="input" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
              <option value="draft">پیش‌نویس</option>
              <option value="ready">آماده انتشار</option>
              <option value="published">منتشرشده</option>
              <option value="archived">بایگانی</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button type="button" className="btn btn-primary" onClick={saveGuide} disabled={saving}>
            {saving ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}
            {form.id ? "ذخیره تغییرات" : "ثبت راهنما"}
          </button>
        </div>
      </section>

      {isOwner && (
        <section className="glass-solid flex flex-wrap items-end gap-3 p-5">
          <div>
            <label className="label">سقف هر فایل (مگابایت)</label>
            <input type="number" className="input !w-36" value={limits.maxFileMb} onChange={(e) => setLimits((l) => ({ ...l, maxFileMb: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="label">سهمیه هر مدیر (مگابایت)</label>
            <input type="number" className="input !w-36" value={limits.quotaPerAdminMb} onChange={(e) => setLimits((l) => ({ ...l, quotaPerAdminMb: Number(e.target.value) }))} />
          </div>
          <button type="button" className="btn btn-primary" onClick={saveLimits}>ذخیره سهمیه</button>
        </section>
      )}

      {/* List */}
      <div className="glass-solid tbl-wrap">
        <table className="tbl">
          <thead>
            <tr><th>عنوان</th><th>دسته</th><th>دسترسی</th><th>وضعیت</th><th>بازدید</th><th>تاریخ</th><th>عملیات</th></tr>
          </thead>
          <tbody>
            {guides.map((g) => (
              <tr key={g.id}>
                <td className="font-bold">{g.title}</td>
                <td>{HELP_CATEGORIES[g.category] ?? g.category}</td>
                <td>{g.visibility === "public" ? "عمومی" : g.visibility === "auth" ? "اعضا" : "مدیران"}</td>
                <td><StatusBadge status={g.status} /></td>
                <td className="num">{fa(g.views)}</td>
                <td className="text-xs text-muted">{formatJalali(g.updatedAt)}</td>
                <td>
                  <div className="flex gap-1">
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => setForm({
                      id: g.id, title: g.title, summary: g.summary ?? "", body: g.body, category: g.category,
                      videoFileId: g.videoFileId, videoUrl: g.videoUrl ?? "", thumbnailUrl: g.thumbnailUrl ?? "",
                      visibility: g.visibility, status: g.status, sortOrder: g.sortOrder,
                    })}>ویرایش</button>
                    <Link className="btn btn-sm" href={`/help/${g.id}`}>مشاهده</Link>
                    <button type="button" className="btn btn-sm btn-danger" onClick={() => removeGuide(g.id)} aria-label="حذف"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
