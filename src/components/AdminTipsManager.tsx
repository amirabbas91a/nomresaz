"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, FileUp, Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useToast } from "./Toast";
import { Empty } from "./ui";
import { fa } from "@/lib/jalali";
import { subjectIcon, TIP_ICON_CHOICES, tipIcon } from "@/lib/tips-ui";

type Subject = { id: number; name: string; icon: string | null; imageUrl: string | null; active: boolean };
type Chapter = { id: number; subjectId: number | null; number: number; title: string; icon: string | null; sortOrder: number; active: boolean };
type Tip = {
  id: number; title: string; body: string; subjectId: number | null; chapterId: number | null;
  topic: string | null; icon: string | null; sortOrder: number; status: string;
  sourceFileId: string | null; sourcePage: number | null;
};
type Tab = "tips" | "chapters" | "subjects" | "import";

async function api(body: Record<string, unknown>) {
  const r = await fetch("/api/admin/tips", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "عملیات ناموفق بود");
  return j;
}

function IconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--glass-bg-2)] text-xl" aria-hidden>
          {value || "💡"}
        </span>
        <input
          className="input !w-24 text-center"
          value={value}
          maxLength={16}
          placeholder="شکلک"
          aria-label="شکلک دلخواه"
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {TIP_ICON_CHOICES.map((emoji) => (
          <button
            key={emoji}
            type="button"
            aria-label={`انتخاب شکلک ${emoji}`}
            aria-pressed={value === emoji}
            className={`grid h-9 w-9 place-items-center rounded-lg text-lg transition hover:scale-110 ${value === emoji ? "bg-[var(--brand-soft)] ring-2 ring-[var(--brand)]" : "bg-[var(--glass-bg-2)]"}`}
            onClick={() => onChange(emoji)}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AdminTipsManager() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("tips");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [tips, setTips] = useState<Tip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/tips");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "خطا در بارگذاری");
      setSubjects(j.subjects ?? []);
      setChapters(j.chapters ?? []);
      setTips(j.tips ?? []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در بارگذاری");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/tips")
      .then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }))
      .then(({ ok, j }) => {
        if (cancelled) return;
        if (!ok) throw new Error(j.error ?? "خطا در بارگذاری");
        setSubjects(j.subjects ?? []);
        setChapters(j.chapters ?? []);
        setTips(j.tips ?? []);
        setError("");
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "خطا در بارگذاری");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const draftCount = tips.filter((t) => t.status === "draft").length;
  const tabs: { key: Tab; label: string }[] = [
    { key: "tips", label: `نکته‌ها${draftCount ? ` (${fa(draftCount)} پیش‌نویس)` : ""}` },
    { key: "chapters", label: "درس‌های کتاب" },
    { key: "subjects", label: "شکلک و تصویر درس‌ها" },
    { key: "import", label: "وارد کردن از PDF کتاب" },
  ];

  if (loading) return <div className="grid gap-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-16" />)}</div>;

  return (
    <div>
      <div className="chip-row mb-5" role="tablist" aria-label="بخش‌های مدیریت نکته‌ها">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className="chip" onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {error && <div role="alert" className="badge badge-danger mb-3 !rounded-xl !px-3 !py-2">{error}</div>}
      {tab === "tips" && <TipsTab subjects={subjects} chapters={chapters} tips={tips} reload={load} toast={toast} />}
      {tab === "chapters" && <ChaptersTab subjects={subjects} chapters={chapters} reload={load} toast={toast} />}
      {tab === "subjects" && <SubjectsTab subjects={subjects} reload={load} toast={toast} />}
      {tab === "import" && (
        <ImportTab
          subjects={subjects}
          toast={toast}
          onImported={() => {
            load();
            setTab("tips");
          }}
        />
      )}
    </div>
  );
}

type Toast = ReturnType<typeof useToast>;

/* ───────────────────────── نکته‌ها ───────────────────────── */
function TipsTab({ subjects, chapters, tips, reload, toast }: { subjects: Subject[]; chapters: Chapter[]; tips: Tip[]; reload: () => void; toast: Toast }) {
  const [subjectFilter, setSubjectFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState<Tip | "new" | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () =>
      tips.filter(
        (t) =>
          (!subjectFilter || String(t.subjectId) === subjectFilter) &&
          (!statusFilter || t.status === statusFilter),
      ),
    [tips, subjectFilter, statusFilter],
  );
  const subjectName = (id: number | null) => subjects.find((s) => s.id === id)?.name ?? "بدون درس";
  const chapterLabel = (t: Tip) => {
    const c = chapters.find((ch) => ch.id === t.chapterId);
    return c ? `درس ${fa(c.number)} · ${c.title}` : "بدون درس کتاب";
  };
  const draftIds = filtered.filter((t) => t.status === "draft").map((t) => t.id);

  async function publish(ids: number[]) {
    if (!ids.length) return;
    setBusy(true);
    try {
      const j = await api({ action: "tips.publish", ids });
      toast("ok", `${fa(j.published)} نکته منتشر شد.`);
      setSelected(new Set());
      reload();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "انتشار ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function remove(tip: Tip) {
    if (!confirm(`نکته «${tip.title}» حذف شود؟`)) return;
    try {
      await api({ action: "tip.delete", id: tip.id });
      toast("ok", "حذف شد.");
      reload();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "حذف ناموفق بود");
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select className="input !w-auto" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} aria-label="فیلتر درس">
          <option value="">همه درس‌ها</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className="input !w-auto" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="فیلتر وضعیت">
          <option value="">همه وضعیت‌ها</option>
          <option value="published">منتشرشده</option>
          <option value="draft">پیش‌نویس (در انتظار تأیید)</option>
        </select>
        <div className="flex-1" />
        {selected.size > 0 && (
          <button type="button" className="btn" disabled={busy} onClick={() => publish([...selected])}>
            <Check size={17} /> انتشار انتخاب‌شده‌ها ({fa(selected.size)})
          </button>
        )}
        {draftIds.length > 0 && (
          <button type="button" className="btn" disabled={busy} onClick={() => publish(draftIds)}>
            انتشار همه پیش‌نویس‌های این فهرست ({fa(draftIds.length)})
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
          <Plus size={17} /> نکته جدید
        </button>
      </div>

      <p className="hint mb-4">
        نکته‌های پیش‌نویس (از جمله خروجی PDF کتاب) برای دانش‌آموز دیده نمی‌شوند؛ متن هرکدام را با کتاب مقایسه و ویرایش کنید، بعد منتشر کنید.
      </p>

      {editing && (
        <TipForm
          subjects={subjects}
          chapters={chapters}
          tip={editing === "new" ? null : editing}
          toast={toast}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}

      {filtered.length === 0 ? (
        <Empty title="نکته‌ای در این فهرست نیست" />
      ) : (
        <div className="grid gap-2.5">
          {filtered.map((t) => (
            <article key={t.id} className="glass-solid flex items-start gap-3 p-3.5">
              {t.status === "draft" && (
                <input
                  type="checkbox"
                  className="mt-1.5 h-4 w-4 flex-none"
                  aria-label={`انتخاب نکته ${t.title} برای انتشار`}
                  checked={selected.has(t.id)}
                  onChange={(e) =>
                    setSelected((prev) => {
                      const s = new Set(prev);
                      if (e.target.checked) s.add(t.id);
                      else s.delete(t.id);
                      return s;
                    })
                  }
                />
              )}
              <span className="text-2xl" aria-hidden>{tipIcon(t.icon)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="min-w-0">{t.title}</b>
                  {t.status === "draft" ? (
                    <span className="badge badge-warn">پیش‌نویس</span>
                  ) : (
                    <span className="badge badge-ok">منتشرشده</span>
                  )}
                  {t.sourcePage != null && <span className="badge">از PDF · صفحه {fa(t.sourcePage)}</span>}
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  {subjectName(t.subjectId)} · {chapterLabel(t)}{t.topic ? ` · ${t.topic}` : ""}
                </div>
                <p className="m-0 mt-1 line-clamp-2 text-sm text-muted">{t.body}</p>
              </div>
              <div className="flex flex-none gap-1">
                {t.status === "draft" && (
                  <button type="button" className="btn btn-ghost btn-icon btn-sm text-ok" disabled={busy} onClick={() => publish([t.id])} aria-label="تأیید و انتشار">
                    <Check size={17} />
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setEditing(t)} aria-label="ویرایش">
                  <Pencil size={16} />
                </button>
                <button type="button" className="btn btn-ghost btn-icon btn-sm text-danger" onClick={() => remove(t)} aria-label="حذف">
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function TipForm({ subjects, chapters, tip, toast, onClose, onSaved }: { subjects: Subject[]; chapters: Chapter[]; tip: Tip | null; toast: Toast; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(tip?.title ?? "");
  const [body, setBody] = useState(tip?.body ?? "");
  const [subjectId, setSubjectId] = useState(tip?.subjectId ? String(tip.subjectId) : "");
  const [chapterId, setChapterId] = useState(tip?.chapterId ? String(tip.chapterId) : "");
  const [topic, setTopic] = useState(tip?.topic ?? "");
  const [icon, setIcon] = useState(tip?.icon ?? "💡");
  const [status, setStatus] = useState(tip?.status ?? "published");
  const [sortOrder, setSortOrder] = useState(String(tip?.sortOrder ?? 0));
  const [busy, setBusy] = useState(false);
  const subjectChapters = chapters.filter((c) => String(c.subjectId) === subjectId);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api({
        action: tip ? "tip.update" : "tip.create",
        ...(tip ? { id: tip.id } : {}),
        title,
        body,
        subjectId: subjectId ? Number(subjectId) : null,
        chapterId: chapterId ? Number(chapterId) : null,
        topic: topic || null,
        icon,
        status,
        sortOrder: Number(sortOrder) || 0,
      });
      toast("ok", "نکته ذخیره شد.");
      onSaved();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "ذخیره ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="glass-solid mb-5 grid gap-4 p-4 sm:grid-cols-2">
      <h3 className="m-0 font-extrabold sm:col-span-2">{tip ? "ویرایش نکته" : "نکته جدید"}</h3>
      <div>
        <label className="label" htmlFor="tip-title">عنوان نکته (دقیقاً روی کارت نمایش داده می‌شود) *</label>
        <input id="tip-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
      </div>
      <div>
        <label className="label" htmlFor="tip-topic">موضوع</label>
        <input id="tip-topic" className="input" value={topic} onChange={(e) => setTopic(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="tip-subject">درس</label>
        <select
          id="tip-subject"
          className="input"
          value={subjectId}
          onChange={(e) => {
            setSubjectId(e.target.value);
            setChapterId("");
          }}
        >
          <option value="">— انتخاب درس —</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="tip-chapter">درس کتاب</label>
        <select id="tip-chapter" className="input" value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
          <option value="">— بدون درس کتاب —</option>
          {subjectChapters.map((c) => (
            <option key={c.id} value={c.id}>درس {fa(c.number)} · {c.title}</option>
          ))}
        </select>
        {subjectId && subjectChapters.length === 0 && <div className="hint mt-1">برای این درس هنوز «درس کتاب» ثبت نشده؛ از زبانه درس‌های کتاب بسازید.</div>}
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="tip-body">متن کامل نکته *</label>
        <textarea id="tip-body" className="input" rows={6} value={body} onChange={(e) => setBody(e.target.value)} required />
      </div>
      <div>
        <span className="label">شکلک نکته</span>
        <IconPicker value={icon} onChange={setIcon} />
      </div>
      <div className="grid gap-4">
        <div>
          <label className="label" htmlFor="tip-status">وضعیت</label>
          <select id="tip-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="published">منتشرشده</option>
            <option value="draft">پیش‌نویس</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="tip-sort">ترتیب نمایش</label>
          <input id="tip-sort" className="input" type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        </div>
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <button type="button" className="btn" onClick={onClose}>انصراف</button>
        <button className="btn btn-primary" disabled={busy}>{busy && <Loader2 size={17} className="spin" />}ذخیره نکته</button>
      </div>
    </form>
  );
}

/* ───────────────────────── درس‌های کتاب ───────────────────────── */
function ChaptersTab({ subjects, chapters, reload, toast }: { subjects: Subject[]; chapters: Chapter[]; reload: () => void; toast: Toast }) {
  const [editing, setEditing] = useState<Chapter | "new" | null>(null);
  const [subjectFilter, setSubjectFilter] = useState("");
  const filtered = chapters.filter((c) => !subjectFilter || String(c.subjectId) === subjectFilter);
  const subjectName = (id: number | null) => subjects.find((s) => s.id === id)?.name ?? "بدون درس";

  async function remove(c: Chapter) {
    if (!confirm(`درس کتاب «${c.title}» حذف شود؟ نکته‌هایش حذف نمی‌شوند و به بخش عمومی می‌روند.`)) return;
    try {
      await api({ action: "chapter.delete", id: c.id });
      toast("ok", "حذف شد.");
      reload();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "حذف ناموفق بود");
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select className="input !w-auto" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} aria-label="فیلتر درس">
          <option value="">همه درس‌ها</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <div className="flex-1" />
        <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
          <Plus size={17} /> درس کتاب جدید
        </button>
      </div>
      <p className="hint mb-4">درس کتاب وقتی برای دانش‌آموز دیده می‌شود که دست‌کم یک نکته منتشرشده داشته باشد.</p>
      {editing && (
        <ChapterForm
          subjects={subjects}
          chapter={editing === "new" ? null : editing}
          toast={toast}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {filtered.length === 0 ? (
        <Empty title="درس کتابی ثبت نشده" text="مثلاً برای ریاضی: درس ۱، درس ۲ و … را اینجا بسازید." />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {filtered.map((c) => (
            <article key={c.id} className="glass-solid flex items-center gap-3 p-3.5">
              <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-[var(--brand-soft)] text-lg font-extrabold" aria-hidden>
                {fa(c.number)}
              </span>
              <div className="min-w-0 flex-1">
                <b className="block truncate">{tipIcon(c.icon)} {c.title}</b>
                <span className="text-xs text-muted">{subjectName(c.subjectId)}{c.active ? "" : " · غیرفعال"}</span>
              </div>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setEditing(c)} aria-label="ویرایش">
                <Pencil size={16} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon btn-sm text-danger" onClick={() => remove(c)} aria-label="حذف">
                <Trash2 size={16} />
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function ChapterForm({ subjects, chapter, toast, onClose, onSaved }: { subjects: Subject[]; chapter: Chapter | null; toast: Toast; onClose: () => void; onSaved: () => void }) {
  const [subjectId, setSubjectId] = useState(chapter?.subjectId ? String(chapter.subjectId) : "");
  const [number, setNumber] = useState(String(chapter?.number ?? 1));
  const [title, setTitle] = useState(chapter?.title ?? "");
  const [icon, setIcon] = useState(chapter?.icon ?? "📖");
  const [active, setActive] = useState(chapter?.active ?? true);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!subjectId) {
      toast("error", "درس را انتخاب کنید.");
      return;
    }
    setBusy(true);
    try {
      await api({
        action: chapter ? "chapter.update" : "chapter.create",
        ...(chapter ? { id: chapter.id } : {}),
        subjectId: Number(subjectId),
        number: Number(number) || 1,
        title,
        icon,
        sortOrder: Number(number) || 1,
        active,
      });
      toast("ok", "درس کتاب ذخیره شد.");
      onSaved();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "ذخیره ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="glass-solid mb-5 grid gap-4 p-4 sm:grid-cols-2">
      <h3 className="m-0 font-extrabold sm:col-span-2">{chapter ? "ویرایش درس کتاب" : "درس کتاب جدید"}</h3>
      <div>
        <label className="label" htmlFor="ch-subject">درس *</label>
        <select id="ch-subject" className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required>
          <option value="">— انتخاب درس —</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="ch-number">شماره درس کتاب *</label>
        <input id="ch-number" className="input" type="number" min={0} value={number} onChange={(e) => setNumber(e.target.value)} required />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="ch-title">عنوان درس کتاب *</label>
        <input id="ch-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: عددهای صحیح" required />
      </div>
      <div>
        <span className="label">شکلک</span>
        <IconPicker value={icon} onChange={setIcon} />
      </div>
      <div className="flex items-center gap-3 pt-6">
        <button type="button" role="switch" aria-checked={active} className="switch" onClick={() => setActive(!active)} aria-label="فعال" />
        <span className="text-sm font-semibold">فعال</span>
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <button type="button" className="btn" onClick={onClose}>انصراف</button>
        <button className="btn btn-primary" disabled={busy}>{busy && <Loader2 size={17} className="spin" />}ذخیره</button>
      </div>
    </form>
  );
}

/* ───────────────────────── شکلک درس‌ها ───────────────────────── */
function SubjectsTab({ subjects, reload, toast }: { subjects: Subject[]; reload: () => void; toast: Toast }) {
  return (
    <div className="grid gap-3">
      <p className="hint m-0">برای هر درس یک شکلک یا تصویر انتخاب کنید؛ روی کارت درس در صفحه نکته‌های درسی نمایش داده می‌شود. اگر تصویری باشد، همان نشان داده می‌شود. افزودن، ویرایش و حذف خودِ درس‌ها از <Link className="font-bold text-brand" href="/admin/subjects">صفحه درس‌ها و استادان</Link> انجام می‌شود.</p>
      {subjects.map((s) => (
        <SubjectIconRow key={s.id} subject={s} reload={reload} toast={toast} />
      ))}
    </div>
  );
}

function SubjectIconRow({ subject, reload, toast }: { subject: Subject; reload: () => void; toast: Toast }) {
  const [icon, setIcon] = useState(subject.icon ?? subjectIcon(subject.name));
  const [imageUrl, setImageUrl] = useState(subject.imageUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("public", "1");
      const r = await fetch("/api/files", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "بارگذاری ناموفق بود");
      setImageUrl(j.url);
      toast("ok", "تصویر بارگذاری شد؛ برای اعمال، ذخیره کنید.");
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "بارگذاری ناموفق بود");
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      await api({ action: "subject.update", id: subject.id, icon, imageUrl: imageUrl || null });
      toast("ok", `شکلک «${subject.name}» ذخیره شد.`);
      reload();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "ذخیره ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="glass-solid grid gap-4 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
      <div>
        <b className="mb-2 block text-base">{subject.name}</b>
        <IconPicker value={icon} onChange={setIcon} />
      </div>
      <div>
        <span className="label">تصویر درس (اختیاری)</span>
        <div className="flex items-center gap-2">
          {imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
          )}
          <input
            className="input ltr min-w-0 flex-1 text-left"
            placeholder="https://… یا بارگذاری تصویر"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            aria-label={`تصویر ${subject.name}`}
          />
          <button type="button" className="btn flex-none" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 size={16} className="spin" /> : <Upload size={16} />} بارگذاری
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </div>
        {imageUrl && (
          <button type="button" className="btn btn-ghost btn-sm mt-1" onClick={() => setImageUrl("")}>
            حذف تصویر (نمایش شکلک)
          </button>
        )}
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
        {busy && <Loader2 size={16} className="spin" />}ذخیره
      </button>
    </article>
  );
}

/* ───────────────────────── وارد کردن PDF ───────────────────────── */
function ImportTab({ subjects, toast, onImported }: { subjects: Subject[]; toast: Toast; onImported: () => void }) {
  const [subjectId, setSubjectId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fromPage, setFromPage] = useState("1");
  const [toPage, setToPage] = useState("");
  const [useAi, setUseAi] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!subjectId) return toast("error", "درس را انتخاب کنید.");
    if (!file) return toast("error", "فایل PDF کتاب را انتخاب کنید.");
    setBusy(true);
    setResult("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("subjectId", subjectId);
      fd.append("fromPage", fromPage || "1");
      if (toPage) fd.append("toPage", toPage);
      fd.append("useAi", useAi ? "1" : "0");
      const r = await fetch("/api/admin/tips/import", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "وارد کردن ناموفق بود");
      const msg = `${fa(j.drafts)} پیش‌نویس نکته از صفحه‌های ${fa(j.fromPage)} تا ${fa(j.toPage)} ساخته شد${j.method === "ai" ? " (با هوش مصنوعی، فقط از روی متن کتاب)" : " (صفحه‌به‌صفحه از متن کتاب)"}. ${j.note ?? ""} حالا در زبانه «نکته‌ها» آن‌ها را با کتاب بررسی و منتشر کنید.`;
      setResult(msg);
      toast("ok", "پیش‌نویس‌ها ساخته شدند.");
      onImported();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "وارد کردن ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="glass-solid grid max-w-2xl gap-4 p-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h3 className="m-0 flex items-center gap-2 font-extrabold"><FileUp size={20} /> وارد کردن نکته از PDF کتاب درسی</h3>
        <p className="hint mt-1">
          PDF کتاب رسمی همان پایه را بارگذاری کنید. متن واقعی کتاب استخراج می‌شود و نکته‌ها به‌صورت <b>پیش‌نویس</b> ساخته می‌شوند؛
          هیچ‌چیز بدون بررسی و تأیید شما برای دانش‌آموز نمایش داده نمی‌شود و محتوای ساختگی تولید نمی‌شود.
          اگر PDF اسکن تصویری باشد و متن نداشته باشد، چیزی ثبت نمی‌شود. در هر بار حداکثر ۶۰ صفحه و ۱۵ مگابایت.
        </p>
      </div>
      <div>
        <label className="label" htmlFor="imp-subject">درس *</label>
        <select id="imp-subject" className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required>
          <option value="">— انتخاب درس —</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="imp-file">فایل PDF کتاب *</label>
        <input id="imp-file" className="input" type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
      </div>
      <div>
        <label className="label" htmlFor="imp-from">از صفحه</label>
        <input id="imp-from" className="input" type="number" min={1} value={fromPage} onChange={(e) => setFromPage(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="imp-to">تا صفحه (خالی = تا آخر)</label>
        <input id="imp-to" className="input" type="number" min={1} value={toPage} onChange={(e) => setToPage(e.target.value)} />
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="button" role="switch" aria-checked={useAi} className="switch" onClick={() => setUseAi(!useAi)} aria-label="استخراج نکته با هوش مصنوعی" />
        <span className="text-sm">
          <b>استخراج نکته با هوش مصنوعی</b>
          <span className="block text-xs text-muted">فقط از روی متن استخراج‌شده کتاب نکته می‌سازد؛ اگر خاموش باشد، متن هر صفحه یک پیش‌نویس می‌شود تا خودتان ویرایش کنید.</span>
        </span>
      </div>
      {result && <p role="status" className="badge badge-ok !rounded-xl !px-3 !py-2 sm:col-span-2">{result}</p>}
      <div className="flex justify-end sm:col-span-2">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? <Loader2 size={17} className="spin" /> : <FileUp size={17} />}
          {busy ? "در حال استخراج متن کتاب…" : "استخراج و ساخت پیش‌نویس"}
        </button>
      </div>
    </form>
  );
}
