"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { StatusBadge } from "./ui";
import { useToast } from "./Toast";

type LessonRow = { id: number; title: string; subjectName: string | null; chapter: string | null; status: string };
type Sub = { id: number; name: string };

export function AdminLessonsManager({ items, subjects }: { items: LessonRow[]; subjects: Sub[] }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({ subjectId: "", chapter: "", topic: "", title: "", summary: "", body: "", imageUrl: "", videoUrl: "", readMinutes: 5, status: "published" });

  async function create() {
    if (!form.title.trim()) return toast("error", "عنوان درس‌نامه الزامی است.");
    const r = await fetch("/api/admin/lessons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        subjectId: form.subjectId ? Number(form.subjectId) : null,
        readMinutes: Number(form.readMinutes) || 5,
      }),
    });
    if (r.ok) {
      toast("ok", "درس‌نامه ثبت شد.");
      setForm({ subjectId: "", chapter: "", topic: "", title: "", summary: "", body: "", imageUrl: "", videoUrl: "", readMinutes: 5, status: "published" });
      router.refresh();
    } else toast("error", "خطا در ثبت درس‌نامه");
  }

  async function remove(id: number) {
    if (!confirm("حذف شود؟")) return;
    const r = await fetch(`/api/admin/lessons?id=${id}`, { method: "DELETE" });
    if (r.ok) {
      toast("ok", "حذف شد.");
      router.refresh();
    }
  }

  return (
    <div className="grid gap-6">
      <section className="glass-solid grid gap-3 p-5 sm:grid-cols-2">
        <h3 className="m-0 text-base font-extrabold sm:col-span-2">ساخت درس‌نامه جدید</h3>
        <input className="input" placeholder="عنوان درس‌نامه" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
        <select className="input" value={form.subjectId} onChange={(e) => setForm((f) => ({ ...f, subjectId: e.target.value }))}>
          <option value="">— انتخاب درس —</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input className="input" placeholder="فصل (مثلاً فصل اول)" value={form.chapter} onChange={(e) => setForm((f) => ({ ...f, chapter: e.target.value }))} />
        <select className="input" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
          <option value="draft">پیش‌نویس</option><option value="review">در انتظار بازبینی</option><option value="published">منتشرشده</option><option value="archived">بایگانی</option>
        </select>
        <input className="input sm:col-span-2" placeholder="خلاصه کوتاه" value={form.summary} onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))} />
        <textarea className="input sm:col-span-2" rows={6} placeholder="متن درس‌نامه (Markdown فارسی با تیتر # و ## برای فهرست خودکار)..." value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} />
        <input className="input ltr" placeholder="نشانی تصویر (اختیاری)" value={form.imageUrl} onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))} />
        <button type="button" className="btn btn-primary" onClick={create}><Plus size={16} />ثبت درس‌نامه</button>
      </section>

      <div className="glass-solid tbl-wrap">
        <table className="tbl"><thead><tr><th>عنوان</th><th>درس</th><th>فصل</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>
          {items.map((l) => (
            <tr key={l.id}>
              <td className="font-bold">{l.title}</td><td>{l.subjectName ?? "—"}</td><td>{l.chapter ?? "—"}</td><td><StatusBadge status={l.status} /></td>
              <td><div className="flex gap-1"><Link className="btn btn-sm" href={`/lessons/${l.id}`}>مشاهده</Link><button className="btn btn-sm btn-danger" onClick={() => remove(l.id)}><Trash2 size={14} /></button></div></td>
            </tr>
          ))}
        </tbody></table>
      </div>
    </div>
  );
}
