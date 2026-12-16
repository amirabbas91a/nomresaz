import Link from "next/link";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { Bookmark, BookOpen, Clock, Search } from "lucide-react";
import { db } from "@/db";
import { lessonProgress, lessons, subjects } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { fa } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getActiveSubjects } from "@/lib/settings";
import { Empty, PageHeader, SectionTitle } from "@/components/ui";

export const metadata = { title: "درس‌خانه" };

export default async function LessonsPage({ searchParams }: { searchParams: Promise<{ subject?: string; chapter?: string; q?: string; saved?: string }> }) {
  const user = await requireUser();
  await ensureUpgradedSchema();
  const sp = await searchParams;
  const savedOnly = sp.saved === "1";

  const conds = [eq(lessons.status, "published")];
  if (sp.subject && Number(sp.subject)) conds.push(eq(lessons.subjectId, Number(sp.subject)));
  if (sp.chapter?.trim()) conds.push(eq(lessons.chapter, sp.chapter.trim()));
  if (sp.q?.trim()) {
    const like = `%${sp.q.trim()}%`;
    conds.push(or(ilike(lessons.title, like), ilike(lessons.body, like), ilike(lessons.chapter, like))!);
  }

  const [subs, rawRows, recent] = await Promise.all([
    getActiveSubjects(),
    db
      .select({ l: lessons, sub: subjects.name, pct: lessonProgress.scrollPct, bookmarked: lessonProgress.bookmarked })
      .from(lessons)
      .leftJoin(subjects, eq(subjects.id, lessons.subjectId))
      .leftJoin(lessonProgress, and(eq(lessonProgress.lessonId, lessons.id), eq(lessonProgress.userId, user.id)))
      .where(and(...conds))
      .orderBy(desc(lessons.publishedAt), desc(lessons.createdAt))
      .limit(120),
    db
      .select({ id: lessons.id, title: lessons.title, pct: lessonProgress.scrollPct, sub: subjects.name })
      .from(lessonProgress)
      .innerJoin(lessons, eq(lessons.id, lessonProgress.lessonId))
      .leftJoin(subjects, eq(subjects.id, lessons.subjectId))
      .where(and(eq(lessonProgress.userId, user.id), eq(lessons.status, "published")))
      .orderBy(desc(lessonProgress.updatedAt))
      .limit(3),
  ]);

  const rows = savedOnly ? rawRows.filter((r) => r.bookmarked) : rawRows;
  const chapters = Array.from(new Set(rawRows.map((r) => r.l.chapter).filter((c): c is string => !!c?.trim()))).slice(0, 12);

  const href = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const m = { ...sp, ...o };
    for (const [k, v] of Object.entries(m)) if (v) p.set(k, v);
    const s = p.toString();
    return `/lessons${s ? `?${s}` : ""}`;
  };

  return (
    <div className="grid gap-6">
      <PageHeader title="درس‌خانه" subtitle="درس‌نامه‌ها، مفاهیم، فرمول‌ها و تمرین‌های تفکیک‌شده بر اساس درس و فصل" />

      {recent.length > 0 && !sp.q && !sp.subject && !savedOnly && (
        <section>
          <SectionTitle>آخرین درس‌های مشاهده‌شده</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-3">
            {recent.map((r) => (
              <Link key={r.id} href={`/lessons/${r.id}`} className="glass card-hover grid gap-2 p-4">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span className="truncate">{r.sub ?? "عمومی"}</span>
                  <span className="font-bold text-teal">{fa(r.pct)}٪</span>
                </div>
                <div className="truncate text-sm font-extrabold">{r.title}</div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--glass-bg-2)]">
                  <div className="h-full rounded-full bg-[var(--teal)]" style={{ width: `${Math.max(4, r.pct)}%` }} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div>
        <form className="glass mb-4 flex flex-wrap gap-2 p-3" role="search">
          <div className="relative min-w-[200px] flex-1">
            <Search size={17} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
            <input name="q" defaultValue={sp.q} className="input !ps-10" placeholder="جست‌وجو در عنوان، فصل یا متن درس‌نامه…" />
          </div>
          {sp.subject && <input type="hidden" name="subject" value={sp.subject} />}
          {savedOnly && <input type="hidden" name="saved" value="1" />}
          <button className="btn btn-primary">جست‌وجو</button>
        </form>

        <div className="chip-row mb-3">
          <Link prefetch={false} href={href({ saved: undefined })} className="chip" aria-pressed={!savedOnly}>همه مطالب</Link>
          <Link prefetch={false} href={href({ saved: "1" })} className="chip" aria-pressed={savedOnly}><Bookmark size={14} />نشان‌شده‌ها</Link>
        </div>

        <div className="chip-row mb-3">
          <Link prefetch={false} href={href({ subject: undefined, chapter: undefined })} className="chip" aria-pressed={!sp.subject}>همه درس‌ها</Link>
          {subs.map((s) => (
            <Link prefetch={false} key={s.id} href={href({ subject: String(s.id), chapter: undefined })} className="chip" aria-pressed={sp.subject === String(s.id)}>{s.name}</Link>
          ))}
        </div>

        {chapters.length > 0 && (
          <div className="chip-row mb-6">
            <Link prefetch={false} href={href({ chapter: undefined })} className="chip !min-h-[30px] !text-xs" aria-pressed={!sp.chapter}>همه فصل‌ها</Link>
            {chapters.map((c) => (
              <Link prefetch={false} key={c} href={href({ chapter: c })} className="chip !min-h-[30px] !text-xs" aria-pressed={sp.chapter === c}>{c}</Link>
            ))}
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <Empty
          title={savedOnly ? "درس نشان‌شده‌ای نداری" : "درس‌نامه‌ای یافت نشد"}
          text={savedOnly ? "هنگام مطالعه هر درس روی دکمه «نشان‌کردن» بزن." : "فیلترها را تغییر بده یا منتظر انتشار درس‌نامه‌های جدید باش."}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ l, sub, pct, bookmarked }) => {
            const p = pct ?? 0;
            return (
              <Link prefetch={false} key={l.id} href={`/lessons/${l.id}`} className="glass-solid card-hover flex flex-col overflow-hidden">
                {l.imageUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={l.imageUrl} alt={l.title} loading="lazy" className="h-36 w-full object-cover" />
                )}
                <div className="flex flex-1 flex-col p-5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {sub && <span className="badge badge-info">{sub}</span>}
                      {l.chapter && <span className="badge">{l.chapter}</span>}
                    </div>
                    {bookmarked && <Bookmark size={15} className="flex-none fill-current text-brand2" />}
                  </div>
                  <h3 className="m-0 font-extrabold">{l.title}</h3>
                  {l.summary && <p className="mb-0 mt-2 line-clamp-2 text-sm text-muted">{l.summary}</p>}
                  {p > 0 && (
                    <div className="mt-3 grid gap-1">
                      <div className="flex justify-between text-[11px] text-muted">
                        <span>پیشرفت مطالعه</span>
                        <span className="font-bold text-teal">{fa(p)}٪</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--glass-bg-2)]">
                        <div className="h-full rounded-full bg-[var(--teal)]" style={{ width: `${p}%` }} />
                      </div>
                    </div>
                  )}
                  <div className="mt-auto flex items-center justify-between pt-4 text-xs text-faint">
                    <span className="inline-flex items-center gap-1"><Clock size={13} />{fa(l.readMinutes)} دقیقه</span>
                    <span className="inline-flex items-center gap-1 font-bold text-brand2"><BookOpen size={13} />{p > 0 && p < 95 ? "ادامه" : "مطالعه"}</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
