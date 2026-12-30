import Link from "next/link";
import { sql } from "drizzle-orm";
import { ArrowLeft, BookOpen, Search } from "lucide-react";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { ensureTipsSchema } from "@/lib/tips-schema";
import { fa } from "@/lib/jalali";
import { progressPct, subjectIcon } from "@/lib/tips-ui";
import { Empty, PageHeader } from "@/components/ui";
import { TipList, type TipCardData } from "@/components/TipList";

export const metadata = { title: "نکته‌های درسی" };
export const dynamic = "force-dynamic";

type SubjectCard = {
  id: number;
  name: string;
  teacher: string | null;
  icon: string | null;
  image_url: string | null;
  chapters: number;
  total: number;
  done: number;
};

export default async function TipsHome({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  await gate("tips");
  await ensureTipsSchema();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";

  const subjectsRes = await db.execute<SubjectCard>(sql`
    SELECT s.id, s.name, s.teacher, s.icon, s.image_url,
      (SELECT count(*)::int FROM tip_chapters c WHERE c.subject_id = s.id AND c.active) AS chapters,
      count(t.id)::int AS total,
      count(p.tip_id)::int AS done
    FROM subjects s
    LEFT JOIN tips t ON t.subject_id = s.id AND t.status = 'published'
    LEFT JOIN tip_progress p ON p.tip_id = t.id AND p.user_id = ${user.id}
    WHERE s.active
    GROUP BY s.id
    ORDER BY s.sort_order, s.id
  `);
  const subjects = subjectsRes.rows;
  // Published tips without a subject (legacy rows) stay reachable under «سایر نکته‌ها».
  const orphanRes = await db.execute<{ total: number; done: number; chapters: number }>(sql`
    SELECT count(t.id)::int AS total, count(p.tip_id)::int AS done,
      (SELECT count(*)::int FROM tip_chapters c WHERE c.subject_id IS NULL AND c.active) AS chapters
    FROM tips t
    LEFT JOIN tip_progress p ON p.tip_id = t.id AND p.user_id = ${user.id}
    WHERE t.subject_id IS NULL AND t.status = 'published'
  `);
  const orphan = orphanRes.rows[0] ?? { total: 0, done: 0, chapters: 0 };
  const total = subjects.reduce((a, s) => a + s.total, 0) + orphan.total;
  const done = subjects.reduce((a, s) => a + s.done, 0) + orphan.done;
  const remaining = total - done;
  const pct = progressPct(done, total);

  let searchTips: TipCardData[] = [];
  let searchStudied: number[] = [];
  if (q) {
    const like = `%${q}%`;
    const res = await db.execute<{
      id: number; title: string; body: string; topic: string | null; icon: string | null;
      subject_name: string | null; chapter_number: number | null; chapter_title: string | null;
      studied: boolean;
    }>(sql`
      SELECT t.id, t.title, t.body, t.topic, t.icon,
        s.name AS subject_name, c.number AS chapter_number, c.title AS chapter_title,
        (p.tip_id IS NOT NULL) AS studied
      FROM tips t
      LEFT JOIN subjects s ON s.id = t.subject_id
      LEFT JOIN tip_chapters c ON c.id = t.chapter_id
      LEFT JOIN tip_progress p ON p.tip_id = t.id AND p.user_id = ${user.id}
      WHERE t.status = 'published'
        AND (t.title ILIKE ${like} OR t.body ILIKE ${like} OR t.topic ILIKE ${like})
      ORDER BY t.subject_id NULLS LAST, c.number NULLS LAST, t.sort_order, t.id
      LIMIT 100
    `);
    searchTips = res.rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      topic: r.topic,
      icon: r.icon,
      lessonLabel: r.chapter_number ? `درس ${fa(r.chapter_number)}` : "نکته درسی",
      contextLabel: [r.subject_name, r.chapter_title].filter(Boolean).join(" · ") || undefined,
    }));
    searchStudied = res.rows.filter((r) => r.studied).map((r) => r.id);
  }

  return (
    <div className="tips-scene">
      <PageHeader title="نکته‌های درسی" subtitle="درس را انتخاب کن، بعد درس کتاب؛ نکته‌ها را بخوان و «مطالعه شد» بزن." />

      {/* ── پیشرفت مطالعه من ── */}
      <section className="tips-progress-hero" aria-label="پیشرفت مطالعه من">
        <div className="tips-ring" style={{ "--pct": pct } as React.CSSProperties} aria-hidden>
          <span>{fa(pct)}٪</span>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-lg font-extrabold sm:text-xl">پیشرفت مطالعه من</h2>
          <div className="tips-progress-stats">
            <span><b>{fa(total)}</b> نکته در مجموع</span>
            <span><b>{fa(done)}</b> مطالعه‌شده</span>
            <span><b>{fa(remaining)}</b> باقی‌مانده</span>
          </div>
          <div className="tips-progress-track mt-3" aria-hidden>
            <i style={{ width: `${pct}%` }} />
          </div>
        </div>
      </section>

      <form className="tips-search" role="search">
        <Search size={19} aria-hidden />
        <input name="q" defaultValue={q} placeholder="جست‌وجوی نکته…" aria-label="جست‌وجوی نکته" />
        <button className="tips-search-btn">جست‌وجو</button>
      </form>

      {q ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="m-0 text-base font-extrabold">نتیجه جست‌وجو برای «{q}»</h2>
            <Link href="/tips" className="tips-back-link">بازگشت به درس‌ها</Link>
          </div>
          {searchTips.length === 0 ? (
            <Empty title="نکته‌ای پیدا نشد" text="عبارت دیگری را امتحان کن." />
          ) : (
            <TipList tips={searchTips} initialStudied={searchStudied} />
          )}
        </>
      ) : subjects.length === 0 ? (
        <Empty title="درسی ثبت نشده" text="به‌زودی درس‌ها و نکته‌ها اینجا قرار می‌گیرند." />
      ) : (
        <div className="tips-subject-grid">
          {subjects.map((s, i) => {
            const sp2 = progressPct(s.done, s.total);
            return (
              <Link
                key={s.id}
                href={`/tips/${s.id}`}
                className="tips-card tips-subject-card"
                style={{ animationDelay: `${Math.min(i, 10) * 50}ms` }}
              >
                <span className="tips-subject-media" aria-hidden>
                  {s.image_url ? (
                    // Admin-chosen subject image
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.image_url} alt="" loading="lazy" />
                  ) : (
                    <span className="tips-subject-emoji">{subjectIcon(s.name, s.icon)}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="tips-subject-name">{s.name}</span>
                  <span className="tips-subject-meta">
                    <BookOpen size={14} aria-hidden />
                    {fa(s.chapters)} درس کتاب · {fa(s.total)} نکته
                    {s.teacher ? ` · ${s.teacher}` : ""}
                  </span>
                  <span className="tips-mini-progress" aria-label={`پیشرفت ${s.name}: ${fa(sp2)} درصد`}>
                    <span className="tips-progress-track"><i style={{ width: `${sp2}%` }} /></span>
                    <b>{fa(sp2)}٪</b>
                  </span>
                </span>
                <ArrowLeft size={20} className="tips-card-arrow" aria-hidden />
              </Link>
            );
          })}
          {orphan.total > 0 && (
            <Link href="/tips/0" className="tips-card tips-subject-card">
              <span className="tips-subject-media" aria-hidden>
                <span className="tips-subject-emoji">📌</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="tips-subject-name">سایر نکته‌ها</span>
                <span className="tips-subject-meta">
                  <BookOpen size={14} aria-hidden />
                  {fa(orphan.chapters)} درس کتاب · {fa(orphan.total)} نکته
                </span>
                <span className="tips-mini-progress" aria-label={`پیشرفت سایر نکته‌ها: ${fa(progressPct(orphan.done, orphan.total))} درصد`}>
                  <span className="tips-progress-track"><i style={{ width: `${progressPct(orphan.done, orphan.total)}%` }} /></span>
                  <b>{fa(progressPct(orphan.done, orphan.total))}٪</b>
                </span>
              </span>
              <ArrowLeft size={20} className="tips-card-arrow" aria-hidden />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
