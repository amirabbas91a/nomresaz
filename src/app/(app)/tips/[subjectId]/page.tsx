import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { ensureTipsSchema } from "@/lib/tips-schema";
import { fa } from "@/lib/jalali";
import { progressPct, subjectIcon, tipIcon } from "@/lib/tips-ui";
import { Empty } from "@/components/ui";

export const dynamic = "force-dynamic";

type ChapterCard = {
  id: number;
  number: number;
  title: string;
  icon: string | null;
  total: number;
  done: number;
};

export default async function TipsSubject({ params }: { params: Promise<{ subjectId: string }> }) {
  const user = await requireUser();
  await gate("tips");
  await ensureTipsSchema();
  const { subjectId } = await params;
  const sid = Number(subjectId);
  if (!Number.isInteger(sid) || sid < 0) notFound();
  // sid = 0 is the virtual «سایر نکته‌ها» subject for legacy tips without a subject.
  const subject =
    sid === 0
      ? { id: 0, name: "سایر نکته‌ها", icon: "📌", image_url: null, description: null }
      : (
          await db.execute<{ id: number; name: string; icon: string | null; image_url: string | null; description: string | null }>(sql`
            SELECT id, name, icon, image_url, description FROM subjects WHERE id = ${sid} AND active
          `)
        ).rows[0];
  if (!subject) notFound();

  // Only book lessons with at least one published tip are shown to students,
  // so imported drafts stay invisible until the admin approves them.
  const chaptersRes = await db.execute<ChapterCard>(sql`
    SELECT c.id, c.number, c.title, c.icon,
      count(t.id)::int AS total,
      count(p.tip_id)::int AS done
    FROM tip_chapters c
    JOIN tips t ON t.chapter_id = c.id AND t.status = 'published'
    LEFT JOIN tip_progress p ON p.tip_id = t.id AND p.user_id = ${user.id}
    WHERE ${sid === 0 ? sql`c.subject_id IS NULL` : sql`c.subject_id = ${sid}`} AND c.active
    GROUP BY c.id
    ORDER BY c.sort_order, c.number, c.id
  `);
  const chapters = chaptersRes.rows;

  const generalRes = await db.execute<{ total: number; done: number }>(sql`
    SELECT count(t.id)::int AS total, count(p.tip_id)::int AS done
    FROM tips t
    LEFT JOIN tip_progress p ON p.tip_id = t.id AND p.user_id = ${user.id}
    WHERE ${sid === 0 ? sql`t.subject_id IS NULL` : sql`t.subject_id = ${sid}`} AND t.status = 'published' AND t.chapter_id IS NULL
  `);
  const general = generalRes.rows[0] ?? { total: 0, done: 0 };

  const total = chapters.reduce((a, c) => a + c.total, 0) + general.total;
  const done = chapters.reduce((a, c) => a + c.done, 0) + general.done;
  const pct = progressPct(done, total);

  return (
    <div className="tips-scene">
      <Link href="/tips" className="tips-back-link">
        <ArrowRight size={16} aria-hidden /> همه درس‌ها
      </Link>

      <header className="tips-subject-head">
        <span className="tips-subject-media is-large" aria-hidden>
          {subject.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={subject.image_url} alt="" />
          ) : (
            <span className="tips-subject-emoji">{subjectIcon(subject.name, subject.icon)}</span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="m-0 text-xl font-extrabold sm:text-2xl">{subject.name}</h1>
          <p className="m-0 mt-1 text-sm text-muted">
            {subject.description || "درس کتاب را انتخاب کن تا نکته‌هایش را ببینی."}
          </p>
          <div className="tips-mini-progress mt-2 max-w-sm" aria-label={`پیشرفت این درس: ${fa(pct)} درصد`}>
            <span className="tips-progress-track"><i style={{ width: `${pct}%` }} /></span>
            <b>{fa(pct)}٪</b>
            <span className="text-xs text-muted">{fa(done)} از {fa(total)} نکته</span>
          </div>
        </div>
      </header>

      {chapters.length === 0 && general.total === 0 ? (
        <Empty title="هنوز نکته‌ای برای این درس منتشر نشده" text="به‌زودی نکته‌های این درس اینجا قرار می‌گیرند." />
      ) : (
        <div className="tips-chapter-grid">
          {chapters.map((c, i) => {
            const cp = progressPct(c.done, c.total);
            const complete = c.total > 0 && c.done === c.total;
            return (
              <Link
                key={c.id}
                href={`/tips/${sid}/${c.id}`}
                className={`tips-card tips-chapter-card${complete ? " is-complete" : ""}`}
                style={{ animationDelay: `${Math.min(i, 12) * 45}ms` }}
              >
                <span className="tips-chapter-number" aria-hidden>
                  {complete ? <Check size={22} /> : fa(c.number)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="tips-chapter-kicker">
                    <span aria-hidden>{tipIcon(c.icon)}</span> درس {fa(c.number)}
                  </span>
                  <span className="tips-chapter-title">{c.title}</span>
                  <span className="tips-mini-progress mt-2" aria-label={`پیشرفت: ${fa(cp)} درصد`}>
                    <span className="tips-progress-track"><i style={{ width: `${cp}%` }} /></span>
                    <b>{fa(cp)}٪</b>
                    <span className="text-xs text-muted">{fa(c.done)}/{fa(c.total)} نکته</span>
                  </span>
                </span>
                <ArrowLeft size={20} className="tips-card-arrow" aria-hidden />
              </Link>
            );
          })}

          {general.total > 0 && (
            <Link href={`/tips/${sid}/general`} className="tips-card tips-chapter-card">
              <span className="tips-chapter-number" aria-hidden>📌</span>
              <span className="min-w-0 flex-1">
                <span className="tips-chapter-kicker">بدون درس مشخص</span>
                <span className="tips-chapter-title">نکته‌های عمومی {subject.name}</span>
                <span className="tips-mini-progress mt-2">
                  <span className="tips-progress-track">
                    <i style={{ width: `${progressPct(general.done, general.total)}%` }} />
                  </span>
                  <b>{fa(progressPct(general.done, general.total))}٪</b>
                  <span className="text-xs text-muted">{fa(general.done)}/{fa(general.total)} نکته</span>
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
