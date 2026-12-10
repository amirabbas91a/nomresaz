import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowRight, Clock } from "lucide-react";
import { db } from "@/db";
import { lessonProgress, lessons, subjects } from "@/db/schema";
import { hasPerm, requireUser } from "@/lib/auth";
import { fa, formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { LessonReader } from "@/components/LessonReader";

export const metadata = { title: "مطالعه درس‌نامه" };

export default async function LessonDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  await ensureUpgradedSchema();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const [[row], [prog]] = await Promise.all([
    db.select({ l: lessons, sub: subjects.name }).from(lessons).leftJoin(subjects, eq(subjects.id, lessons.subjectId)).where(eq(lessons.id, id)),
    db.select().from(lessonProgress).where(and(eq(lessonProgress.userId, user.id), eq(lessonProgress.lessonId, id))),
  ]);

  if (!row) notFound();
  const { l, sub } = row;
  if (l.status !== "published" && !hasPerm(user, "lessons")) notFound();

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link prefetch={false} href="/lessons" className="btn btn-sm"><ArrowRight size={15} />بازگشت به درس‌خانه</Link>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {sub && <span className="badge badge-info">{sub}</span>}
          {l.chapter && <span className="badge">{l.chapter}</span>}
          <span className="inline-flex items-center gap-1"><Clock size={13} />{fa(l.readMinutes)} دقیقه</span>
          <span>{formatJalali(l.publishedAt ?? l.updatedAt)}</span>
        </div>
      </div>

      <div className="glass-solid p-5 md:p-6">
        <h1 className="m-0 text-2xl font-extrabold">{l.title}</h1>
        {l.summary && <p className="mb-0 mt-2 text-sm text-muted">{l.summary}</p>}
        {l.videoUrl && <video src={l.videoUrl} controls playsInline preload="metadata" className="mt-4 max-h-[420px] w-full rounded-2xl bg-black" />}
      </div>

      <LessonReader lessonId={l.id} body={l.body} initialBookmarked={prog?.bookmarked ?? false} initialPct={prog?.scrollPct ?? 0} />
    </div>
  );
}
