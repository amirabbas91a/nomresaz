import Link from "next/link";
import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { BookOpen, Clock, Search } from "lucide-react";
import { db } from "@/db";
import { lessons, subjects } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { fa } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "درس‌خانه" };

export default async function LessonsPage({ searchParams }: { searchParams: Promise<{ subject?: string; q?: string }> }) {
  await requireUser();
  await ensureUpgradedSchema();
  const sp = await searchParams;
  const conds = [eq(lessons.status, "published")];
  if (sp.subject && Number(sp.subject)) conds.push(eq(lessons.subjectId, Number(sp.subject)));
  if (sp.q?.trim()) {
    const like = `%${sp.q.trim()}%`;
    conds.push(or(ilike(lessons.title, like), ilike(lessons.body, like), ilike(lessons.chapter, like))!);
  }

  const [subs, rows] = await Promise.all([
    db.select().from(subjects).where(eq(subjects.active, true)).orderBy(asc(subjects.sortOrder)),
    db
      .select({ l: lessons, sub: subjects.name })
      .from(lessons)
      .leftJoin(subjects, eq(subjects.id, lessons.subjectId))
      .where(and(...conds))
      .orderBy(desc(lessons.publishedAt), desc(lessons.createdAt))
      .limit(100),
  ]);

  return (
    <>
      <PageHeader title="درس‌خانه" subtitle="درس‌نامه‌ها، مفاهیم، فرمول‌ها، آزمایش‌ها و تمرین‌های تفکیک‌شده" />
      <form className="glass mb-4 flex flex-wrap gap-2 p-3" role="search">
        <div className="relative min-w-[200px] flex-1">
          <Search size={17} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
          <input name="q" defaultValue={sp.q} className="input !ps-10" placeholder="جست‌وجو در عنوان، فصل یا متن درس‌نامه…" />
        </div>
        {sp.subject && <input type="hidden" name="subject" value={sp.subject} />}
        <button className="btn btn-primary">جست‌وجو</button>
      </form>

      <div className="mb-6 flex flex-wrap gap-2">
        <Link prefetch={false} href="/lessons" className="chip" aria-pressed={!sp.subject}>همه درس‌ها</Link>
        {subs.map((s) => (
          <Link prefetch={false} key={s.id} href={`/lessons?subject=${s.id}`} className="chip" aria-pressed={sp.subject === String(s.id)}>{s.name}</Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <Empty title="هنوز درس‌نامه‌ای منتشر نشده است" text="مدیران آموزشی می‌توانند از پنل مدیریت درس‌نامه‌ها را منتشر کنند." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ l, sub }) => (
            <Link prefetch={false} key={l.id} href={`/lessons/${l.id}`} className="glass-solid card-hover flex flex-col overflow-hidden">
              {l.imageUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={l.imageUrl} alt={l.title} loading="lazy" className="h-36 w-full object-cover" />
              )}
              <div className="flex flex-1 flex-col p-5">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  {sub && <span className="badge badge-info">{sub}</span>}
                  {l.chapter && <span className="badge">{l.chapter}</span>}
                </div>
                <h3 className="m-0 font-extrabold">{l.title}</h3>
                {l.summary && <p className="mb-0 mt-2 line-clamp-2 text-sm text-muted">{l.summary}</p>}
                <div className="mt-auto flex items-center justify-between pt-4 text-xs text-faint">
                  <span className="inline-flex items-center gap-1"><Clock size={13} />{fa(l.readMinutes)} دقیقه مطالعه</span>
                  <span className="inline-flex items-center gap-1 font-bold text-brand"><BookOpen size={13} />مطالعه</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
