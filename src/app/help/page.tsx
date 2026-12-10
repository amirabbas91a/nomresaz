import Link from "next/link";
import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { ArrowRight, BookOpen, Film, PlayCircle, Search, Sparkles } from "lucide-react";
import { db } from "@/db";
import { helpGuides } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fa, formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { Empty } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "راهنما" };

const CATEGORIES: Record<string, string> = {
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

export default async function HelpHomePage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string }> }) {
  await ensureUpgradedSchema();
  const [user, sp] = await Promise.all([getCurrentUser(), searchParams]);
  const isStaff = (user?.permissions.length ?? 0) > 0;

  const visCond = isStaff
    ? or(eq(helpGuides.visibility, "public"), eq(helpGuides.visibility, "auth"), eq(helpGuides.visibility, "staff"))
    : user
      ? or(eq(helpGuides.visibility, "public"), eq(helpGuides.visibility, "auth"))
      : eq(helpGuides.visibility, "public");

  const conds = [eq(helpGuides.status, "published"), visCond];
  if (sp.cat && CATEGORIES[sp.cat]) conds.push(eq(helpGuides.category, sp.cat));
  if (sp.q?.trim()) {
    const like = `%${sp.q.trim()}%`;
    conds.push(or(ilike(helpGuides.title, like), ilike(helpGuides.summary, like), ilike(helpGuides.body, like))!);
  }

  const rows = await db
    .select()
    .from(helpGuides)
    .where(and(...conds))
    .orderBy(asc(helpGuides.sortOrder), desc(helpGuides.createdAt))
    .limit(60);

  const popular = [...rows].sort((a, b) => b.views - a.views).slice(0, 4);

  return (
    <main className="mx-auto max-w-[1180px] px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="badge badge-info mb-2"><Sparkles size={13} />مرکز آموزش تصویری و متنی</span>
          <h1 className="m-0 text-2xl font-extrabold md:text-3xl">راهنما</h1>
          <p className="m-0 mt-1 text-sm text-muted">آموزش کامل بخش‌های نمره‌ساز برای دانش‌آموزان، مدیران و مالک</p>
        </div>
        <Link prefetch={false} href={user ? "/dashboard" : "/"} className="btn btn-sm">
          <ArrowRight size={16} />
          {user ? "بازگشت به داشبورد" : "صفحه اصلی"}
        </Link>
      </div>

      <form className="glass mb-5 flex flex-wrap gap-2 p-3" role="search">
        <div className="relative min-w-[200px] flex-1">
          <Search size={17} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
          <input name="q" defaultValue={sp.q} className="input !ps-10" placeholder="جست‌وجو در راهنماها و ویدئوها…" aria-label="جست‌وجو" />
        </div>
        {sp.cat && <input type="hidden" name="cat" value={sp.cat} />}
        <button className="btn btn-primary">جست‌وجو</button>
      </form>

      <div className="mb-6 flex flex-wrap gap-2">
        <Link prefetch={false} href="/help" className="chip" aria-pressed={!sp.cat}>همه دسته‌ها</Link>
        {Object.entries(CATEGORIES).map(([k, l]) => (
          <Link prefetch={false} key={k} href={`/help?cat=${k}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`} className="chip" aria-pressed={sp.cat === k}>
            {l}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <Empty title="هنوز راهنمایی منتشر نشده است" text="مدیران می‌توانند از بخش مدیریت راهنما، ویدئوها و آموزش‌ها را اضافه کنند." />
      ) : (
        <div className="grid gap-8">
          {popular.length > 0 && !sp.q && !sp.cat && (
            <section>
              <h2 className="mb-3 text-lg font-extrabold">راهنماهای محبوب و شروع سریع</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {popular.map((g) => (
                  <Link prefetch={false} key={g.id} href={`/help/${g.id}`} className="glass card-hover block overflow-hidden">
                    {g.thumbnailUrl && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={g.thumbnailUrl} alt={g.title} loading="lazy" className="h-32 w-full object-cover" />
                    )}
                    <div className="p-4">
                      <span className="badge badge-info mb-1.5">{CATEGORIES[g.category] ?? g.category}</span>
                      <h3 className="m-0 text-sm font-extrabold">{g.title}</h3>
                      <div className="mt-2 flex items-center justify-between text-xs text-muted">
                        <span>{g.videoFileId || g.videoUrl ? "ویدئو + متن" : "متنی"}</span>
                        <span>{fa(g.views)} بازدید</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-lg font-extrabold">همه آموزش‌ها</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((g) => (
                <Link prefetch={false} key={g.id} href={`/help/${g.id}`} className="glass-solid card-hover flex flex-col overflow-hidden">
                  {g.thumbnailUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={g.thumbnailUrl} alt={g.title} loading="lazy" className="h-40 w-full object-cover" />
                  )}
                  <div className="flex flex-1 flex-col p-5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="badge badge-info">{CATEGORIES[g.category] ?? g.category}</span>
                      {(g.videoFileId || g.videoUrl) ? <PlayCircle size={17} className="text-brand" /> : <BookOpen size={17} className="text-brand" />}
                    </div>
                    <h3 className="m-0 font-extrabold">{g.title}</h3>
                    {g.summary && <p className="mb-0 mt-2 line-clamp-2 text-sm text-muted">{g.summary}</p>}
                    <div className="mt-auto flex items-center justify-between pt-4 text-xs text-faint">
                      <span>{formatJalali(g.updatedAt)}</span>
                      <span>{fa(g.views)} بازدید</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
