import Link from "next/link";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { Bookmark, Download, FileText, Film, Image as ImageIcon, LayoutGrid, List, Presentation, Search } from "lucide-react";
import { db } from "@/db";
import { files, libraryProgress, resourceBookmarks, resources, subjects } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getActiveSubjects } from "@/lib/settings";
import { fileSizeLabel } from "@/lib/utils";
import { BookmarkButton } from "@/components/BookmarkButton";
import { Empty, PageHeader, SectionTitle } from "@/components/ui";

export const metadata = { title: "کتابخانه" };
const KINDS: Record<string, string> = {
  pdf: "PDF",
  handout: "جزوه",
  sample: "نمونه سؤال",
  answers: "پاسخ‌نامه",
  image: "تصویر",
  slides: "ارائه",
  video: "ویدئو",
  note: "نکته",
  file: "فایل",
  other: "سایر",
};
const KIND_ICON: Record<string, typeof FileText> = { image: ImageIcon, slides: Presentation, video: Film };

export default async function Library({ searchParams }: { searchParams: Promise<{ subject?: string; kind?: string; q?: string; sort?: string; view?: string; saved?: string }> }) {
  const user = await requireUser();
  await gate("library");
  await ensureUpgradedSchema();
  const sp = await searchParams;
  const savedOnly = sp.saved === "1";

  const conds = [eq(resources.status, "published")];
  if (sp.subject && Number(sp.subject)) conds.push(eq(resources.subjectId, Number(sp.subject)));
  if (sp.kind && KINDS[sp.kind]) conds.push(eq(resources.kind, sp.kind));
  if (sp.q?.trim()) conds.push(or(ilike(resources.title, `%${sp.q.trim()}%`), ilike(resources.description, `%${sp.q.trim()}%`), ilike(resources.chapter, `%${sp.q.trim()}%`))!);

  const [subs, rawRows, recent] = await Promise.all([
    getActiveSubjects(),
    db
      .select({ r: resources, sub: subjects.name, mime: files.mime, size: files.size, fileName: files.name, bm: resourceBookmarks.resourceId })
      .from(resources)
      .leftJoin(subjects, eq(subjects.id, resources.subjectId))
      .leftJoin(files, eq(files.id, resources.fileId))
      .leftJoin(resourceBookmarks, and(eq(resourceBookmarks.resourceId, resources.id), eq(resourceBookmarks.userId, user.id)))
      .where(and(...conds))
      .orderBy(sp.sort === "popular" ? desc(resources.downloads) : desc(resources.createdAt))
      .limit(120),
    db
      .select({ id: resources.id, title: resources.title, fileId: resources.fileId, allowDownload: resources.allowDownload, externalUrl: resources.externalUrl, sub: subjects.name })
      .from(libraryProgress)
      .innerJoin(resources, eq(resources.id, libraryProgress.resourceId))
      .leftJoin(subjects, eq(subjects.id, resources.subjectId))
      .where(and(eq(libraryProgress.userId, user.id), eq(resources.status, "published")))
      .orderBy(desc(libraryProgress.updatedAt))
      .limit(4),
  ]);

  const rows = savedOnly ? rawRows.filter((x) => !!x.bm) : rawRows;
  const view = sp.view === "list" ? "list" : "grid";
  const href = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const m = { ...sp, ...o };
    for (const [k, v] of Object.entries(m)) if (v) p.set(k, v);
    const s = p.toString();
    return `/library${s ? `?${s}` : ""}`;
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title="کتابخانه منابع"
        subtitle="جزوه، PDF، نمونه سؤال، پاسخ‌نامه و ویدئوهای آموزشی به تفکیک درس"
        actions={
          <div className="flex gap-1">
            <Link prefetch={false} href={href({ view: "grid" })} className="btn btn-icon" aria-label="نمای شبکه‌ای" aria-pressed={view === "grid"}><LayoutGrid size={18} /></Link>
            <Link prefetch={false} href={href({ view: "list" })} className="btn btn-icon" aria-label="نمای فهرستی" aria-pressed={view === "list"}><List size={18} /></Link>
          </div>
        }
      />

      {recent.length > 0 && !sp.q && !sp.subject && !savedOnly && (
        <section>
          <SectionTitle>منابع اخیر تو</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recent.map((r) => {
              const inner = (
                <>
                  <div className="truncate text-sm font-extrabold">{r.title}</div>
                  <div className="mt-1 text-xs text-muted">{r.sub ?? "عمومی"}</div>
                </>
              );
              return r.fileId && r.allowDownload ? (
                <a key={r.id} href={`/api/files/${r.fileId}?dl=1`} download className="glass card-hover block p-4">{inner}</a>
              ) : !r.fileId && r.externalUrl ? (
                <a key={r.id} href={r.externalUrl} target="_blank" rel="noopener noreferrer" className="glass card-hover block p-4">{inner}</a>
              ) : (
                <div key={r.id} className="glass block p-4">{inner}</div>
              );
            })}
          </div>
        </section>
      )}

      <div>
        <form className="glass mb-4 flex flex-wrap items-center gap-2 p-3" role="search">
          <div className="relative min-w-[200px] flex-1">
            <Search size={17} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
            <input name="q" defaultValue={sp.q} className="input !ps-10" placeholder="جست‌وجو در عنوان، فصل یا توضیح…" aria-label="جست‌وجو" />
          </div>
          {sp.subject && <input type="hidden" name="subject" value={sp.subject} />}
          {sp.kind && <input type="hidden" name="kind" value={sp.kind} />}
          {savedOnly && <input type="hidden" name="saved" value="1" />}
          <select name="sort" defaultValue={sp.sort ?? "new"} className="input !w-auto" aria-label="مرتب‌سازی">
            <option value="new">تازه‌ترین</option>
            <option value="popular">پردانلودترین</option>
          </select>
          <button className="btn btn-primary">اعمال</button>
        </form>
        <div className="chip-row mb-3">
          <Link prefetch={false} className="chip" href={href({ saved: undefined })} aria-pressed={!savedOnly}>همه منابع</Link>
          <Link prefetch={false} className="chip" href={href({ saved: "1" })} aria-pressed={savedOnly}><Bookmark size={14} />علاقه‌مندی‌ها</Link>
        </div>
        <div className="chip-row mb-3" aria-label="درس‌ها">
          <Link prefetch={false} className="chip" href={href({ subject: undefined })} aria-pressed={!sp.subject}>همه درس‌ها</Link>
          {subs.map((s) => <Link prefetch={false} key={s.id} className="chip" href={href({ subject: String(s.id) })} aria-pressed={sp.subject === String(s.id)}>{s.name}</Link>)}
        </div>
        <div className="chip-row mb-2" aria-label="نوع منبع">
          <Link prefetch={false} className="chip" href={href({ kind: undefined })} aria-pressed={!sp.kind}>همه انواع</Link>
          {Object.entries(KINDS).map(([k, l]) => <Link prefetch={false} key={k} className="chip" href={href({ kind: k })} aria-pressed={sp.kind === k}>{l}</Link>)}
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty
          title={savedOnly ? "منبعی در علاقه‌مندی‌ها نیست" : "منبعی یافت نشد"}
          text={savedOnly ? "روی آیکون نشان هر منبع کلیک کن تا اینجا ذخیره شود." : "فیلترها را تغییر بده؛ یا هنوز منبعی منتشر نشده است."}
        />
      ) : (
        <div className={view === "grid" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "grid gap-3"}>
          {rows.map(({ r, sub, size, fileName, bm }) => {
            const Icon = KIND_ICON[r.kind] ?? FileText;
            return (
              <article key={r.id} className={`glass card-hover flex gap-4 p-5 ${view === "grid" ? "flex-col" : "flex-wrap items-center"}`}>
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-[var(--brand-soft)] text-brand2"><Icon size={21} /></span>
                  <div className="min-w-0 flex-1">
                    <h3 className="m-0 text-sm font-extrabold leading-7 sm:text-base">{r.fileId && r.allowDownload ? <a href={`/api/files/${r.fileId}?dl=1`} download={fileName ?? true}>{r.title}</a> : !r.fileId && r.externalUrl ? <a href={r.externalUrl} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}</h3>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <span className="badge badge-info">{KINDS[r.kind] ?? r.kind}</span>
                      {sub && <span className="badge">{sub}</span>}
                      {r.chapter && <span className="badge">{r.chapter}</span>}
                    </div>
                  </div>
                  <BookmarkButton resourceId={r.id} initial={!!bm} />
                </div>
                {view === "grid" && r.description && <p className="m-0 line-clamp-2 flex-1 text-sm text-muted">{r.description}</p>}
                <div className={`flex flex-wrap items-center gap-2 ${view === "list" ? "w-full sm:ms-auto sm:w-auto" : ""}`}>
                  <span className="w-full text-xs text-faint sm:w-auto">{formatJalali(r.createdAt)}{size ? ` — ${fileSizeLabel(size)}` : ""}</span>
                  <span className="hidden flex-1 sm:block" />
                  {r.fileId && r.allowDownload && <a className="btn btn-primary btn-sm w-28 shrink-0 !text-white sm:w-auto" href={`/api/files/${r.fileId}?dl=1`} download={fileName ?? true}><Download size={15} />دانلود</a>}
                  {!r.fileId && r.externalUrl && <a className="btn btn-primary btn-sm shrink-0" href={r.externalUrl} target="_blank" rel="noopener noreferrer">باز کردن</a>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
