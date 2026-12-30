"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowDown, ArrowRight, ArrowUp, Copy, Eye, Film, Heading, Image as ImageIcon, Link2, Loader2, Minus, MousePointerClick, Save, Sparkles, SquareStack, Trash2, Type, Upload,
} from "lucide-react";
import type { AnnouncementBlock } from "@/db/schema";
import { uid } from "@/lib/utils";
import { AnnouncementBlocks } from "./AnnouncementBlocks";
import { useToast } from "./Toast";

type InitialData = {
  id: number | null;
  title: string;
  body: string;
  link: string;
  imageUrl: string;
  coverImageUrl: string;
  blocks: AnnouncementBlock[];
  sortOrder: number;
  active: boolean;
  startsAt: string;
  endsAt: string;
  audience: "all" | "students" | "staff";
  pinned: boolean;
  showOnDashboard: boolean;
  status: "draft" | "published" | "archived";
};

const BLOCK_TYPES: { type: AnnouncementBlock["type"]; label: string; icon: typeof Type }[] = [
  { type: "heading", label: "تیتر / زیرتیتر", icon: Heading },
  { type: "text", label: "متن", icon: Type },
  { type: "image", label: "عکس", icon: ImageIcon },
  { type: "video", label: "ویدیو", icon: Film },
  { type: "link", label: "لینک", icon: Link2 },
  { type: "button", label: "دکمه اختصاصی", icon: MousePointerClick },
  { type: "callout", label: "کادر رنگی", icon: SquareStack },
  { type: "divider", label: "جداکننده / فاصله", icon: Minus },
];

export function AnnouncementBuilder({ initial }: { initial: InitialData }) {
  const router = useRouter();
  const toast = useToast();
  const [id, setId] = useState<number | null>(initial.id);
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const [link, setLink] = useState(initial.link);
  const [coverImageUrl, setCoverImageUrl] = useState(initial.coverImageUrl || initial.imageUrl);
  const [blocks, setBlocks] = useState<AnnouncementBlock[]>(initial.blocks);
  const [sortOrder, setSortOrder] = useState(initial.sortOrder);
  const [active, setActive] = useState(initial.active);
  const [startsAt, setStartsAt] = useState(initial.startsAt);
  const [endsAt, setEndsAt] = useState(initial.endsAt);
  const [audience, setAudience] = useState<"all" | "students" | "staff">(initial.audience);
  const [pinned, setPinned] = useState(initial.pinned);
  const [showOnDashboard, setShowOnDashboard] = useState(initial.showOnDashboard);
  const [status, setStatus] = useState<"draft" | "published" | "archived">(initial.status);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);

  function addBlock(type: AnnouncementBlock["type"]) {
    const b: AnnouncementBlock = {
      id: uid(),
      type,
      text: type === "heading" ? "تیتر بخش" : type === "text" ? "متن اطلاعیه..." : type === "callout" ? "متن نکته مهم..." : "",
      level: type === "heading" ? 2 : undefined,
      fontSize: type === "text" ? "md" : undefined,
      fontWeight: type === "text" ? "normal" : undefined,
      align: "start",
      size: type === "image" ? "full" : undefined,
      tone: type === "callout" ? "info" : undefined,
      space: type === "divider" ? "md" : undefined,
      label: type === "button" ? "مشاهده بیشتر" : type === "link" ? "لینک مرتبط" : type === "callout" ? "توجه" : "",
      url: "",
    };
    setBlocks((prev) => [...prev, b]);
  }

  function updateBlock(bid: string, patch: Partial<AnnouncementBlock>) {
    setBlocks((prev) => prev.map((b) => (b.id === bid ? { ...b, ...patch } : b)));
  }

  function moveBlock(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const copy = [...blocks];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    setBlocks(copy);
  }

  function duplicateBlock(b: AnnouncementBlock) {
    setBlocks((prev) => [...prev, { ...b, id: uid() }]);
  }

  async function uploadMedia(file: File, targetKey: string, onUrl: (url: string) => void) {
    setUploading(targetKey);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("public", "1");
      const r = await fetch("/api/files", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "خطا در آپلود فایل");
      onUrl(j.url);
      toast("ok", "فایل بارگذاری شد.");
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "خطا در بارگذاری");
    }
    setUploading(null);
  }

  async function save(nextStatus?: "draft" | "published" | "archived") {
    setSaving(true);
    const st = nextStatus ?? status;
    const payload = {
      title,
      body,
      link: link || null,
      imageUrl: coverImageUrl || null,
      coverImageUrl: coverImageUrl || null,
      blocks,
      sortOrder: Number(sortOrder) || 0,
      active,
      startsAt: startsAt ? new Date(startsAt).toISOString() : null,
      endsAt: endsAt ? new Date(endsAt).toISOString() : null,
      audience,
      pinned,
      showOnDashboard,
      status: st,
    };

    try {
      const r = await fetch(id ? `/api/admin/announcements/${id}` : "/api/admin/announcements", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "خطا در ذخیره");
      setStatus(st);
      toast("ok", st === "published" ? "اطلاعیه منتشر شد." : "اطلاعیه ذخیره شد.");
      if (!id && j.item?.id) {
        setId(j.item.id);
        router.replace(`/admin/announcements/${j.item.id}`);
      } else {
        router.refresh();
      }
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "خطا");
    }
    setSaving(false);
  }

  return (
    <div className="grid gap-6">
      {/* Top Bar */}
      <div className="glass flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex items-center gap-2">
          <Link href="/admin/announcements" className="btn btn-sm">
            <ArrowRight size={16} />
            فهرست اطلاعیه‌ها
          </Link>
          <span className="badge badge-info">هیچ فیلدی اجباری نیست</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-sm" onClick={() => setPreview((p) => !p)}>
            <Eye size={16} />
            {preview ? "بازگشت به ویرایش" : "پیش‌نمایش صفحه"}
          </button>
          <button type="button" className="btn btn-sm" disabled={saving} onClick={() => save("draft")}>
            {saving && <Loader2 size={14} className="spin" />}
            <Save size={15} />
            ذخیره موقت
          </button>
          <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => save("published")}>
            {saving && <Loader2 size={14} className="spin" />}
            <Sparkles size={15} />
            انتشار اطلاعیه
          </button>
        </div>
      </div>

      {preview ? (
        <div className="glass-solid mx-auto grid w-full max-w-4xl gap-5 overflow-hidden p-6 md:p-8">
          {coverImageUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={coverImageUrl} alt={title || ""} className="mx-auto max-h-[420px] w-full rounded-2xl object-contain" />
          )}
          {title && <h1 className="m-0 text-2xl font-extrabold md:text-3xl">{title}</h1>}
          {body && <p className="m-0 whitespace-pre-line text-base leading-8 text-muted">{body}</p>}
          <AnnouncementBlocks blocks={blocks} />
          {link && (
            <div>
              <a href={link} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
                مشاهده پیوند
              </a>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          {/* Main Content & Blocks */}
          <div className="grid content-start gap-5">
            <section className="glass-solid grid gap-4 p-5">
              <h2 className="m-0 text-base font-extrabold">اطلاعات پایه و جلد A4 (همه اختیاری)</h2>
              <div>
                <label className="label" htmlFor="ann-title">عنوان اطلاعیه (اختیاری)</label>
                <input id="ann-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="می‌تواند خالی بماند..." />
              </div>
              <div>
                <label className="label" htmlFor="ann-body">متن خلاصه یا توضیح (اختیاری)</label>
                <textarea id="ann-body" className="input" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="توضیح کوتاه یا متن اصلی..." />
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                <div>
                  <label className="label" htmlFor="ann-cover">تصویر جلد برگه A4 (اختیاری)</label>
                  <input id="ann-cover" className="input ltr" value={coverImageUrl} onChange={(e) => setCoverImageUrl(e.target.value)} placeholder="https://... یا آپلود کنید" />
                </div>
                <label className="btn cursor-pointer">
                  {uploading === "cover" ? <Loader2 size={16} className="spin" /> : <Upload size={16} />}
                  آپلود عکس جلد
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadMedia(f, "cover", setCoverImageUrl);
                    }}
                  />
                </label>
              </div>
              <div>
                <label className="label" htmlFor="ann-link">لینک خارجی (اختیاری)</label>
                <input id="ann-link" className="input ltr" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://..." />
              </div>
            </section>

            {/* Page Builder Blocks */}
            <section className="glass-solid grid gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="m-0 text-base font-extrabold">بخش‌های صفحه‌ساز ({blocks.length})</h2>
              </div>

              <div className="flex flex-wrap gap-2">
                {BLOCK_TYPES.map((bt) => (
                  <button key={bt.type} type="button" className="btn btn-sm" onClick={() => addBlock(bt.type)}>
                    <bt.icon size={15} />
                    + {bt.label}
                  </button>
                ))}
              </div>

              {blocks.length === 0 ? (
                <div className="glass-2 p-6 text-center text-sm text-muted">
                  هنوز بخشی اضافه نشده است. از دکمه‌های بالا هر نوع محتوایی (متن، تیتر، عکس، ویدیو، لینک، دکمه، کادر رنگی) اضافه کنید.
                </div>
              ) : (
                <div className="grid gap-4">
                  {blocks.map((b, i) => (
                    <div key={b.id} className="glass-2 grid gap-3 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="badge badge-info">{BLOCK_TYPES.find((t) => t.type === b.type)?.label ?? b.type}</span>
                        <span className="flex-1" />
                        <button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={i === 0} onClick={() => moveBlock(i, -1)} aria-label="بالا"><ArrowUp size={15} /></button>
                        <button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={i === blocks.length - 1} onClick={() => moveBlock(i, 1)} aria-label="پایین"><ArrowDown size={15} /></button>
                        <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => duplicateBlock(b)} aria-label="تکرار"><Copy size={15} /></button>
                        <button type="button" className="btn btn-ghost btn-icon btn-sm text-danger" onClick={() => setBlocks((p) => p.filter((x) => x.id !== b.id))} aria-label="حذف"><Trash2 size={15} /></button>
                      </div>

                      {(b.type === "heading" || b.type === "text" || b.type === "callout") && (
                        <>
                          {b.type === "callout" && (
                            <input className="input" placeholder="عنوان کادر (اختیاری)" value={b.label ?? ""} onChange={(e) => updateBlock(b.id, { label: e.target.value })} />
                          )}
                          <textarea
                            className="input"
                            rows={b.type === "heading" ? 2 : 4}
                            placeholder={b.type === "heading" ? "متن تیتر..." : "متن..."}
                            value={b.text ?? ""}
                            onChange={(e) => updateBlock(b.id, { text: e.target.value })}
                          />
                        </>
                      )}

                      {(b.type === "image" || b.type === "video") && (
                        <div className="grid gap-2">
                          <div className="flex flex-wrap gap-2">
                            <input
                              className="input ltr flex-1"
                              placeholder={b.type === "image" ? "آدرس تصویر یا آپلود..." : "آدرس ویدیو (MP4) یا آپلود..."}
                              value={b.url ?? ""}
                              onChange={(e) => updateBlock(b.id, { url: e.target.value })}
                            />
                            <label className="btn btn-sm cursor-pointer">
                              {uploading === b.id ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                              آپلود
                              <input
                                type="file"
                                accept={b.type === "image" ? "image/*" : "video/mp4"}
                                className="sr-only"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) uploadMedia(f, b.id, (url) => updateBlock(b.id, { url }));
                                }}
                              />
                            </label>
                          </div>
                          <input className="input" placeholder="توضیح یا کپشن (اختیاری)" value={b.label ?? ""} onChange={(e) => updateBlock(b.id, { label: e.target.value })} />
                        </div>
                      )}

                      {(b.type === "link" || b.type === "button") && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input className="input" placeholder="متن نمایشی" value={b.label ?? ""} onChange={(e) => updateBlock(b.id, { label: e.target.value })} />
                          <input className="input ltr" placeholder="https://..." value={b.url ?? ""} onChange={(e) => updateBlock(b.id, { url: e.target.value })} />
                        </div>
                      )}

                      {/* Styling Controls */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {b.type === "heading" && (
                          <select className="input !w-auto !py-1" value={b.level ?? 2} onChange={(e) => updateBlock(b.id, { level: Number(e.target.value) as 1 | 2 | 3 })}>
                            <option value={1}>تیتر اصلی (H1)</option>
                            <option value={2}>زیرتیتر (H2)</option>
                            <option value={3}>تیتر کوچک (H3)</option>
                          </select>
                        )}
                        {b.type === "text" && (
                          <>
                            <select className="input !w-auto !py-1" value={b.fontSize ?? "md"} onChange={(e) => updateBlock(b.id, { fontSize: e.target.value as AnnouncementBlock["fontSize"] })}>
                              <option value="sm">اندازه کوچک</option>
                              <option value="md">اندازه متوسط</option>
                              <option value="lg">اندازه بزرگ</option>
                              <option value="xl">اندازه خیلی بزرگ</option>
                            </select>
                            <select className="input !w-auto !py-1" value={b.fontWeight ?? "normal"} onChange={(e) => updateBlock(b.id, { fontWeight: e.target.value as AnnouncementBlock["fontWeight"] })}>
                              <option value="normal">ضخامت عادی</option>
                              <option value="bold">ضخیم (Bold)</option>
                              <option value="extrabold">خیلی ضخیم</option>
                            </select>
                          </>
                        )}
                        {b.type === "image" && (
                          <select className="input !w-auto !py-1" value={b.size ?? "full"} onChange={(e) => updateBlock(b.id, { size: e.target.value as AnnouncementBlock["size"] })}>
                            <option value="sm">کوچک</option>
                            <option value="md">متوسط</option>
                            <option value="lg">بزرگ</option>
                            <option value="full">تمام‌عرض</option>
                          </select>
                        )}
                        {b.type === "callout" && (
                          <select className="input !w-auto !py-1" value={b.tone ?? "info"} onChange={(e) => updateBlock(b.id, { tone: e.target.value as AnnouncementBlock["tone"] })}>
                            <option value="info">آبی (اطلاع‌رسانی)</option>
                            <option value="brand">سرمه‌ای برند</option>
                            <option value="ok">سبز (موفقیت)</option>
                            <option value="warn">نارنجی (هشدار)</option>
                            <option value="danger">قرمز (مهم)</option>
                          </select>
                        )}
                        {b.type === "divider" && (
                          <select className="input !w-auto !py-1" value={b.space ?? "md"} onChange={(e) => updateBlock(b.id, { space: e.target.value as AnnouncementBlock["space"] })}>
                            <option value="sm">فاصله کم</option>
                            <option value="md">فاصله متوسط</option>
                            <option value="lg">فاصله زیاد</option>
                          </select>
                        )}
                        {b.type !== "divider" && b.type !== "callout" && (
                          <>
                            <select className="input !w-auto !py-1" value={b.align ?? "start"} onChange={(e) => updateBlock(b.id, { align: e.target.value as AnnouncementBlock["align"] })}>
                              <option value="start">راست‌چین</option>
                              <option value="center">وسط‌چین</option>
                              <option value="end">چپ‌چین</option>
                            </select>
                            <label className="flex items-center gap-1">
                              رنگ متن/دکمه:
                              <input type="color" value={b.color || "#0f172a"} onChange={(e) => updateBlock(b.id, { color: e.target.value })} />
                            </label>
                            <label className="flex items-center gap-1">
                              پس‌زمینه:
                              <input type="color" value={b.bgColor || "#ffffff"} onChange={(e) => updateBlock(b.id, { bgColor: e.target.value })} />
                              {b.bgColor && (
                                <button type="button" className="text-danger" onClick={() => updateBlock(b.id, { bgColor: undefined })}>×</button>
                              )}
                            </label>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Sidebar Settings */}
          <aside className="grid content-start gap-4">
            <section className="glass-solid grid gap-3 p-5">
              <h2 className="m-0 text-base font-extrabold">تنظیمات انتشار</h2>
              <div>
                <label className="label" htmlFor="ann-status">وضعیت</label>
                <select id="ann-status" className="input" value={status} onChange={(e) => setStatus(e.target.value as "draft" | "published" | "archived")}>
                  <option value="draft">پیش‌نویس</option>
                  <option value="published">منتشرشده</option>
                  <option value="archived">بایگانی</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="ann-aud">گروه مخاطب</label>
                <select id="ann-aud" className="input" value={audience} onChange={(e) => setAudience(e.target.value as "all" | "students" | "staff")}>
                  <option value="all">همه کاربران</option>
                  <option value="students">فقط دانش‌آموزان</option>
                  <option value="staff">فقط مدیران و کادر</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="ann-order">ترتیب نمایش (عدد کمتر = بالاتر)</label>
                <input id="ann-order" type="number" className="input" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} />
              </div>
              <div>
                <label className="label" htmlFor="ann-start">زمان شروع انتشار (اختیاری)</label>
                <input id="ann-start" type="datetime-local" className="input ltr" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="ann-end">زمان پایان نمایش (اختیاری)</label>
                <input id="ann-end" type="datetime-local" className="input ltr" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
              </div>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
                اطلاعیه فعال باشد
              </label>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
                پین / اطلاعیه ویژه
              </label>
              <label className="flex items-start gap-2 text-sm font-bold">
                <input type="checkbox" className="mt-1" checked={showOnDashboard} onChange={(e) => setShowOnDashboard(e.target.checked)} />
                <span>
                  نمایش در اسلایدر بالای داشبورد
                  <span className="mt-0.5 block text-xs font-normal leading-5 text-muted">
                    عکس این اطلاعیه در اسلایدر بزرگ بالای داشبورد دانش‌آموز نمایش داده می‌شود و با کلیک، صفحه همین اطلاعیه باز می‌شود.
                  </span>
                </span>
              </label>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
