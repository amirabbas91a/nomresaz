import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { ArrowRight } from "lucide-react";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { ensureTipsSchema } from "@/lib/tips-schema";
import { fa } from "@/lib/jalali";
import { subjectIcon } from "@/lib/tips-ui";
import { Empty } from "@/components/ui";
import { TipList, type TipCardData } from "@/components/TipList";

export const dynamic = "force-dynamic";

export default async function TipsChapter({
  params,
}: {
  params: Promise<{ subjectId: string; chapterId: string }>;
}) {
  const user = await requireUser();
  await gate("tips");
  await ensureTipsSchema();
  const { subjectId, chapterId } = await params;
  const sid = Number(subjectId);
  if (!Number.isInteger(sid) || sid < 0) notFound();
  const isGeneral = chapterId === "general";
  const cid = isGeneral ? null : Number(chapterId);
  if (!isGeneral && (!Number.isInteger(cid) || (cid as number) <= 0)) notFound();

  const subject =
    sid === 0
      ? { id: 0, name: "سایر نکته‌ها", icon: "📌" }
      : (
          await db.execute<{ id: number; name: string; icon: string | null }>(sql`
            SELECT id, name, icon FROM subjects WHERE id = ${sid} AND active
          `)
        ).rows[0];
  if (!subject) notFound();

  let chapter: { number: number; title: string; icon: string | null } | null = null;
  if (!isGeneral) {
    const chRes = await db.execute<{ number: number; title: string; icon: string | null }>(sql`
      SELECT number, title, icon FROM tip_chapters
      WHERE id = ${cid} AND ${sid === 0 ? sql`subject_id IS NULL` : sql`subject_id = ${sid}`} AND active
    `);
    chapter = chRes.rows[0] ?? null;
    if (!chapter) notFound();
  }

  const tipsRes = await db.execute<{
    id: number; title: string; body: string; topic: string | null; icon: string | null; studied: boolean;
  }>(sql`
    SELECT t.id, t.title, t.body, t.topic, t.icon, (p.tip_id IS NOT NULL) AS studied
    FROM tips t
    LEFT JOIN tip_progress p ON p.tip_id = t.id AND p.user_id = ${user.id}
    WHERE ${sid === 0 ? sql`t.subject_id IS NULL` : sql`t.subject_id = ${sid}`} AND t.status = 'published'
      AND ${isGeneral ? sql`t.chapter_id IS NULL` : sql`t.chapter_id = ${cid}`}
    ORDER BY t.sort_order, t.id
  `);

  const lessonLabel = chapter ? `درس ${fa(chapter.number)}` : "نکته عمومی";
  const tips: TipCardData[] = tipsRes.rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    topic: r.topic,
    icon: r.icon,
    lessonLabel,
  }));
  const studied = tipsRes.rows.filter((r) => r.studied).map((r) => r.id);

  return (
    <div className="tips-scene">
      <Link href={`/tips/${sid}`} className="tips-back-link">
        <ArrowRight size={16} aria-hidden /> درس‌های کتاب {subject.name}
      </Link>

      <header className="tips-subject-head">
        <span className="tips-chapter-number is-large" aria-hidden>
          {chapter ? fa(chapter.number) : subjectIcon(subject.name, subject.icon)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-xs font-bold text-muted">
            {subject.name}
            {chapter ? ` · درس ${fa(chapter.number)}` : ""}
          </p>
          <h1 className="m-0 text-xl font-extrabold sm:text-2xl">
            {chapter ? chapter.title : `نکته‌های عمومی ${subject.name}`}
          </h1>
          <p className="m-0 mt-1 text-sm text-muted">
            روی هر نکته بزن تا متن کاملش باز شود؛ بعد از خواندن، «مطالعه شد» را علامت بزن.
          </p>
        </div>
      </header>

      {tips.length === 0 ? (
        <Empty title="نکته‌ای در این درس منتشر نشده" />
      ) : (
        <TipList tips={tips} initialStudied={studied} />
      )}
    </div>
  );
}
